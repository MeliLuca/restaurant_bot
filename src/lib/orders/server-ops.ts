import type { SupabaseClient } from "@supabase/supabase-js";
import type { CustomSpec } from "@/lib/custom-dish/spec";
import { calcTotals, remainingBalanceCents, unitPriceWithModifiers } from "@/lib/money";
import type {
  Database,
  Order,
  OrderItemSource,
  OrderPayment,
  PaymentKind,
  PaymentMethod,
} from "@/lib/database.types";

/**
 * Order writes that take the Supabase client as an argument instead of
 * reaching for the browser singleton, so the same code runs in the POS and in
 * the QR-ordering bridge (a Node process holding a service key). src/lib/api.ts
 * keeps its old signatures and calls these with getSupabase().
 *
 * Nothing here decides prices from the caller's word alone: unit_price is
 * always base + modifiers through unitPriceWithModifiers, exactly as before.
 */

type Sb = SupabaseClient<Database>;

export interface TicketLineInput {
  /** Fixed order_items.id (QR rounds reuse the guest line id, so the bridge
   * can tell after a crash exactly which lines landed). Omit to let the DB
   * pick one; a batch either sets it on every line or on none. */
  id?: string;
  menuItemId: string;
  /** BASE menu price; modifier adjustments are added on insert */
  unitPrice: number;
  quantity: number;
  /** Note rapide picked for this line; stored comma-joined in order_items.notes */
  notes?: string[];
  /** "Fuori menù" line's own name (order_items.custom_name) */
  customName?: string;
  /** "Su misura" request snapshot (order_items.custom_spec) */
  customSpec?: CustomSpec;
  /** Ingredients added to / removed from this line */
  modifiers?: Array<{
    ingredientId: string;
    name: string;
    priceAdjustment: number;
    isRemoval: boolean;
    /** swap credit of a removal — feeds unit_price, not stored */
    creditPrice?: number;
  }>;
}

/** Insert ticket lines (and their modifier snapshots) on an order; returns the
 * new order_items ids in line order. */
export async function insertOrderItems(
  sb: Sb,
  orderId: string,
  lines: TicketLineInput[],
  source: OrderItemSource = "staff",
): Promise<string[]> {
  const { data, error } = await sb
    .from("order_items")
    .insert(
      lines.map((l) => ({
        ...(l.id ? { id: l.id } : {}),
        order_id: orderId,
        menu_item_id: l.menuItemId,
        quantity: l.quantity,
        // snapshot the price actually charged per unit, modifiers included
        unit_price: unitPriceWithModifiers(l.unitPrice, l.modifiers ?? []),
        notes: l.notes?.length ? l.notes.join(", ") : null,
        custom_name: l.customName?.trim() || null,
        custom_spec: l.customSpec ?? null,
        source,
      })),
    )
    .select("id");
  if (error) throw new Error(error.message);
  const itemIds = data.map((d) => d.id);

  // Per-line variation detail (name + adjustment frozen at order time) for the
  // ticket UI and the print engine; rows return in insert order, so ids align.
  const modifierRows = lines.flatMap((l, idx) =>
    (l.modifiers ?? []).map((m) => ({
      order_item_id: itemIds[idx],
      ingredient_id: m.ingredientId,
      name: m.name,
      price_adjustment: m.priceAdjustment,
      is_removal: m.isRemoval,
    })),
  );
  if (modifierRows.length > 0) {
    const { error: modError } = await sb
      .from("order_item_modifiers")
      .insert(modifierRows);
    if (modError) throw new Error(modError.message);
  }
  return itemIds;
}

/** Re-derive the stored subtotal/tax/total from the order's lines. */
export async function recomputeOrderTotals(sb: Sb, orderId: string): Promise<void> {
  const { data: items, error } = await sb
    .from("order_items")
    .select("quantity, unit_price")
    .eq("order_id", orderId);
  if (error) throw new Error(error.message);

  const { subtotal, tax, total } = calcTotals(
    items.map((i) => ({ unitPrice: i.unit_price, quantity: i.quantity })),
  );
  const { error: updateError } = await sb
    .from("orders")
    .update({ subtotal, tax, total })
    .eq("id", orderId);
  if (updateError) throw new Error(updateError.message);
}

/**
 * Append one round of lines to an order that is already open, and refresh its
 * totals. Never opens an order: a QR round only lands on a table the staff
 * opened (the open check is the caller's job, under its own rules).
 */
export async function appendRound(
  sb: Sb,
  orderId: string,
  lines: TicketLineInput[],
  source: OrderItemSource = "staff",
): Promise<string[]> {
  if (lines.length === 0) throw new Error("Ticket is empty");
  const newItemIds = await insertOrderItems(sb, orderId, lines, source);
  await recomputeOrderTotals(sb, orderId);
  return newItemIds;
}

export async function fetchOrderPaymentsWith(
  sb: Sb,
  orderId: string,
): Promise<OrderPayment[]> {
  const { data, error } = await sb
    .from("order_payments")
    .select("*")
    .eq("order_id", orderId)
    .order("created_at");
  if (error) throw new Error(error.message);
  return data;
}

/** Close an order as paid; true when it was the table's last open split. */
export async function checkoutOrderWith(
  sb: Sb,
  orderId: string,
  tableId: string | null,
): Promise<boolean> {
  const { error } = await sb
    .from("orders")
    .update({ status: "paid", closed_at: new Date().toISOString() })
    .eq("id", orderId);
  if (error) throw new Error(error.message);
  if (!tableId) return false;

  const { data, error: openError } = await sb
    .from("orders")
    .select("id")
    .eq("table_id", tableId)
    .eq("status", "open");
  if (openError) throw new Error(openError.message);
  return data.length === 0;
}

export interface PaymentResult {
  /** Euro amount just charged */
  paidAmount: number;
  /** Cents still owed after this payment */
  remainingCents: number;
  /** True when this payment settled the order (now closed as paid) */
  orderClosed: boolean;
  /** True when this was the table's last open split — the table is now free
   * and the UI should ask whether to flag it dirty or available */
  tableClosed: boolean;
}

export interface RecordPaymentOptions {
  method?: PaymentMethod;
  provider?: string;
  providerRef?: string;
  /** Guest app payment id; unique in the DB, so a repeat insert fails */
  externalId?: string;
  /** Close the order once the balance hits zero (till: yes; online: no —
   * the staff still checks the table out themselves). Default true. */
  autoCheckout?: boolean;
}

/**
 * Record one partial payment, optionally marking the lines it covers as
 * paid, and (by default) close the order once the balance reaches zero.
 */
export async function recordPaymentWith(
  sb: Sb,
  order: Order,
  kind: PaymentKind,
  amountCents: number,
  paidItemIds: string[],
  userId: string | null,
  opts: RecordPaymentOptions = {},
): Promise<PaymentResult> {
  const { data: payment, error } = await sb
    .from("order_payments")
    .insert({
      order_id: order.id,
      kind,
      amount: amountCents / 100,
      created_by: userId,
      method: opts.method ?? "till",
      provider: opts.provider ?? null,
      provider_ref: opts.providerRef ?? null,
      external_id: opts.externalId ?? null,
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);

  if (paidItemIds.length > 0) {
    const { error: markError } = await sb
      .from("order_items")
      .update({ paid_by_payment_id: payment.id })
      .in("id", paidItemIds)
      .eq("order_id", order.id)
      .is("paid_by_payment_id", null);
    if (markError) throw new Error(markError.message);
  }

  // Re-read payments so concurrent splits from another till still converge
  const payments = await fetchOrderPaymentsWith(sb, order.id);
  const remainingCents = remainingBalanceCents(order, payments);

  let orderClosed = false;
  let tableClosed = false;
  if (remainingCents <= 0 && (opts.autoCheckout ?? true)) {
    orderClosed = true;
    tableClosed = await checkoutOrderWith(sb, order.id, order.table_id);
  }
  return { paidAmount: amountCents / 100, remainingCents, orderClosed, tableClosed };
}
