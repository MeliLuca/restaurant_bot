import { PaymentRecord, type PaymentAck, type SettingsSnapshot } from "@rms/qr-contracts";
import { recordPaymentWith } from "@/lib/orders/server-ops";
import { evenSharesLeft, previewEvenShareCents, previewItemsPaymentCents } from "@/lib/pos/bill-preview";
import { remainingBalanceCents } from "@/lib/money";
import type { Order } from "@/lib/database.types";
import type { Sb } from "./local";
import { errorMessage } from "./util";

/**
 * Record one online payment that already succeeded at the provider.
 *
 * The money was taken, so it is ALWAYS recorded when the order exists — a
 * changed bill, a switched-off mode or lines paid meanwhile at the till only
 * turn the answer into "recorded_with_mismatch" for the staff to sort out.
 * order_payments.external_id is unique: a payment seen again is answered
 * "recorded" from the row already there.
 */
export async function processPayment(
  sb: Sb,
  raw: unknown,
  deps: { settings: SettingsSnapshot },
): Promise<PaymentAck | null> {
  const parsed = PaymentRecord.safeParse(raw);
  if (!parsed.success) {
    const id = (raw as { paymentId?: unknown })?.paymentId;
    if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) return null;
    return {
      paymentId: id,
      status: "failed",
      message: `malformed payment: ${parsed.error.issues[0]?.path.join(".")} ${parsed.error.issues[0]?.message}`.slice(0, 500),
    };
  }
  const p = parsed.data;

  const existing = await findByExternalId(sb, p.paymentId);
  if (existing) return repeat(sb, p, existing);

  const { data: order, error } = await sb
    .from("orders")
    .select("*")
    .eq("id", p.orderId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!order) {
    // nothing to attach it to: the cloud keeps it and staff must refund/settle
    return {
      paymentId: p.paymentId,
      status: "failed",
      message: "order not found locally: payment kept in the guest app, settle by hand",
    };
  }

  const [itemsRes, paysRes] = await Promise.all([
    sb
      .from("order_items")
      .select("id, unit_price, quantity, paid_by_payment_id")
      .eq("order_id", p.orderId),
    sb.from("order_payments").select("id, kind, amount").eq("order_id", p.orderId),
  ]);
  if (itemsRes.error) throw new Error(itemsRes.error.message);
  if (paysRes.error) throw new Error(paysRes.error.message);
  const items = itemsRes.data;
  const payments = paysRes.data;

  const problems: string[] = [];
  if (order.status !== "open") problems.push(`order is ${order.status}`);
  if (!deps.settings.payModes[p.mode]) problems.push(`mode ${p.mode} is switched off`);

  let markIds: string[] = [];
  let expected: number;
  if (p.mode === "items") {
    const byId = new Map(items.map((i) => [i.id, i]));
    const missing = p.itemIds.filter((id) => !byId.has(id));
    const paid = p.itemIds.filter((id) => byId.get(id)?.paid_by_payment_id);
    if (p.itemIds.length === 0) problems.push("no lines picked");
    if (missing.length) problems.push(`${missing.length} line(s) no longer on the bill`);
    if (paid.length) problems.push(`${paid.length} line(s) already paid`);
    markIds = p.itemIds.filter((id) => byId.has(id) && !byId.get(id)!.paid_by_payment_id);
    expected = previewItemsPaymentCents(order, items, payments, markIds);
  } else if (p.mode === "even") {
    if (!p.shares) problems.push("even share without a head-count");
    expected = previewEvenShareCents(order, payments, evenSharesLeft(payments, p.shares ?? 1));
  } else {
    expected = Math.max(remainingBalanceCents(order, payments), 0);
  }
  if (expected !== p.amountCents) {
    problems.push(`charged ${fmt(p.amountCents)}, bill now says ${fmt(expected)}`);
  }

  let localId: string;
  try {
    await recordPaymentWith(
      sb,
      order as Order,
      // full stays "full": stored as "even" it would count as an alla-romana share
      p.mode,
      p.amountCents,
      markIds,
      null,
      {
        method: "online",
        provider: p.provider,
        providerRef: p.providerRef,
        externalId: p.paymentId,
        autoCheckout: false,
      },
    );
    const row = await findByExternalId(sb, p.paymentId);
    if (!row) throw new Error("payment insert not found afterwards");
    localId = row.id;
  } catch (e) {
    // a concurrent bridge (or a retried insert) got there first
    const row = await findByExternalId(sb, p.paymentId);
    if (row) return repeat(sb, p, row);
    return { paymentId: p.paymentId, status: "failed", message: errorMessage(e).slice(0, 500) };
  }

  return problems.length
    ? {
        paymentId: p.paymentId,
        status: "recorded_with_mismatch",
        localPaymentId: localId,
        message: problems.join("; ").slice(0, 500),
      }
    : { paymentId: p.paymentId, status: "recorded", localPaymentId: localId };
}

const fmt = (cents: number) => `€${(cents / 100).toFixed(2)}`;

async function findByExternalId(sb: Sb, externalId: string) {
  const { data, error } = await sb
    .from("order_payments")
    .select("id, order_id")
    .eq("external_id", externalId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

/** Already recorded: finish marking lines if a crash cut the first try short
 * (the update only touches still-unpaid lines of that order), then answer. */
async function repeat(
  sb: Sb,
  p: PaymentRecord,
  row: { id: string; order_id: string },
): Promise<PaymentAck> {
  if (p.mode === "items" && p.itemIds.length) {
    await sb
      .from("order_items")
      .update({ paid_by_payment_id: row.id })
      .in("id", p.itemIds)
      .eq("order_id", row.order_id)
      .is("paid_by_payment_id", null);
  }
  return { paymentId: p.paymentId, status: "recorded", localPaymentId: row.id };
}
