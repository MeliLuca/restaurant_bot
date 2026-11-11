import { getSupabase } from "@/lib/supabase/client";
import { fetchOpenOrder, sendToKitchen, updateTableStatus } from "@/lib/api";
import { TAX_RATE } from "@/lib/constants";
import type {
  Category,
  MenuItem,
  QrBridgeStatus,
  QrOrderingSettings,
} from "@/lib/database.types";
import { newQrToken, normalizePublicUrl } from "./helpers";

/**
 * Staff-side data access for "Ordina dal tavolo" (QR). The guest app never
 * reads this database: the bridge publishes what these screens decide.
 */

// ---------------------------------------------------------------------------
// Settings (singleton row) and bridge status
// ---------------------------------------------------------------------------

export async function fetchQrSettings(): Promise<QrOrderingSettings> {
  const { data, error } = await getSupabase()
    .from("qr_ordering_settings")
    .select("*")
    .eq("id", true)
    .single();
  if (error) throw new Error(error.message);
  return data;
}

export type QrSettingsPatch = Partial<
  Pick<
    QrOrderingSettings,
    "enabled" | "allow_variations" | "pay_full" | "pay_items" | "pay_even" | "public_url"
  >
>;

/** Save some switches. updated_at moves on every write: the bridge uses it to
 * know the guest app needs the new settings. */
export async function updateQrSettings(patch: QrSettingsPatch): Promise<QrOrderingSettings> {
  const clean = { ...patch };
  if ("public_url" in clean) clean.public_url = normalizePublicUrl(clean.public_url);
  const { data, error } = await getSupabase()
    .from("qr_ordering_settings")
    .update({ ...clean, updated_at: new Date().toISOString() })
    .eq("id", true)
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data;
}

export async function fetchBridgeStatus(): Promise<QrBridgeStatus | null> {
  const { data, error } = await getSupabase()
    .from("qr_bridge_status")
    .select("*")
    .eq("id", true)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

// ---------------------------------------------------------------------------
// Table QRs
// ---------------------------------------------------------------------------

/** Give a table a new QR: every printed copy of the old one stops working,
 * and phones that joined with it are signed out (they scan the new one). */
export async function regenerateQrToken(tableId: string): Promise<string> {
  const token = newQrToken();
  const { error } = await getSupabase()
    .from("tables")
    .update({ qr_token: token })
    .eq("id", tableId);
  if (error) throw new Error(error.message);
  return token;
}

// ---------------------------------------------------------------------------
// Online menu: visibility and descriptions
// ---------------------------------------------------------------------------

export async function setCategoryVisibleOnline(id: string, visible: boolean): Promise<void> {
  const { error } = await getSupabase()
    .from("categories")
    .update({ visible_online: visible })
    .eq("id", id);
  if (error) throw new Error(error.message);
}

export type OnlineMenuItem = Pick<
  MenuItem,
  | "id"
  | "name"
  | "codice"
  | "category_id"
  | "description"
  | "visible_online"
  | "is_available"
  | "is_coperto"
  | "is_custom"
  | "price"
>;

export interface OnlineItemsPage {
  items: OnlineMenuItem[];
  /** Matching rows in all pages */
  total: number;
}

export const ONLINE_ITEMS_PAGE = 50;

/** A search term as a quoted PostgREST value: commas and brackets are safe
 * inside the quotes; quotes, backslashes and LIKE wildcards are dropped. */
function likeValue(s: string): string {
  return `"%${s.replace(/["\\%_*]/g, "")}%"`;
}

/**
 * One page of menu items for the "Menù online" tab, filtered by category
 * and/or a name/codice search. Server-side paging: the menu has thousands.
 */
export async function fetchOnlineItemsPage(opts: {
  categoryId: string | null;
  search: string;
  page: number;
}): Promise<OnlineItemsPage> {
  let query = getSupabase()
    .from("menu_items")
    .select(
      "id, name, codice, category_id, description, visible_online, is_available, is_coperto, is_custom, price",
      { count: "exact" },
    );
  if (opts.categoryId) query = query.eq("category_id", opts.categoryId);
  const q = opts.search.trim();
  if (q) {
    const like = likeValue(q);
    query = query.or(`name.ilike.${like},codice.ilike.${like}`);
  }
  const from = opts.page * ONLINE_ITEMS_PAGE;
  const { data, error, count } = await query
    .order("sort_order")
    .order("name")
    .range(from, from + ONLINE_ITEMS_PAGE - 1);
  if (error) throw new Error(error.message);
  return { items: data, total: count ?? data.length };
}

/** How many items each category hides from the online menu */
export async function fetchHiddenCounts(): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  const PAGE = 1000;
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await getSupabase()
      .from("menu_items")
      .select("category_id")
      .eq("visible_online", false)
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    for (const r of data) counts.set(r.category_id, (counts.get(r.category_id) ?? 0) + 1);
    if (data.length < PAGE) break;
  }
  return counts;
}

export async function setItemVisibleOnline(id: string, visible: boolean): Promise<void> {
  const { error } = await getSupabase()
    .from("menu_items")
    .update({ visible_online: visible })
    .eq("id", id);
  if (error) throw new Error(error.message);
}

/** Blank text clears the description (the DB refuses an empty string) */
export async function setItemDescription(id: string, text: string): Promise<string | null> {
  const value = text.trim() || null;
  const { error } = await getSupabase()
    .from("menu_items")
    .update({ description: value })
    .eq("id", id);
  if (error) throw new Error(error.message);
  return value;
}

export type { Category };

// ---------------------------------------------------------------------------
// Payments taken online (badge "Pagato online")
// ---------------------------------------------------------------------------

/** Of these open orders, the ones with at least one online payment */
export async function fetchOnlinePaidOrderIds(orderIds: string[]): Promise<Set<string>> {
  if (orderIds.length === 0) return new Set();
  const { data, error } = await getSupabase()
    .from("order_payments")
    .select("order_id")
    .eq("method", "online")
    .in("order_id", orderIds);
  if (error) throw new Error(error.message);
  return new Set(data.map((r) => r.order_id));
}

// ---------------------------------------------------------------------------
// "Apri tavolo": open the check before anyone orders
// ---------------------------------------------------------------------------

/**
 * Open a free table for `covers` guests: creates its whole-table order with
 * the coperto line (through sendToKitchen, so price snapshot, totals and the
 * occupied status are exactly what a first POS round does) and marks the
 * table occupied. Guests can order from the QR only once this is done.
 *
 * No coperto product, or zero covers: the order opens empty with that count.
 * Throws if the table already has an open whole-table order.
 */
export async function openTable(
  tableId: string,
  covers: number,
  openedBy: string | null,
): Promise<string> {
  if (!Number.isInteger(covers) || covers < 0) {
    throw new Error("Covers must be a whole number, zero or more");
  }
  if (await fetchOpenOrder(tableId, null)) throw new Error("ALREADY_OPEN");

  const { data: coperto, error } = await getSupabase()
    .from("menu_items")
    .select("id, price")
    .eq("is_coperto", true)
    .maybeSingle();
  if (error) throw new Error(error.message);

  if (coperto && covers > 0) {
    const round = await sendToKitchen(
      tableId,
      [{ menuItemId: coperto.id, unitPrice: coperto.price, quantity: covers }],
      null,
      openedBy,
      covers,
    );
    return round.orderId;
  }

  const { data, error: insError } = await getSupabase()
    .from("orders")
    .insert({
      table_id: tableId,
      subtable: null,
      tax_rate: TAX_RATE,
      opened_by: openedBy,
      covers,
    })
    .select("id")
    .single();
  if (insError) throw new Error(insError.message);
  await updateTableStatus(tableId, "occupied");
  return data.id;
}
