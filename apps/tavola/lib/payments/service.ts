import {
  PAYMENT_LOCK_MINUTES,
  type BillLine,
  type BillPayment,
  type BillSnapshot,
  type CreatePaymentBody,
  type CreatePaymentResponse,
  type PaymentView,
} from "@rms/qr-contracts";
import { remainingBalanceCents } from "@/lib/money";
import {
  evenSharesLeft,
  previewEvenShareCents,
  previewItemsPaymentCents,
} from "@/lib/pos/bill-preview";
import { db, uuids, type Db } from "../db";
import { env } from "../env";
import type { Guest } from "../guest-auth";
import { lockActiveSession } from "../guest-auth";
import { ApiError } from "../http";
import { requireModule } from "../snapshots";
import type { PaymentProvider } from "./provider";
import { activeProvider, providerForWebhook } from "./registry";

export interface PaymentRow {
  id: string;
  session_id: string;
  device_id: string | null;
  mode: "full" | "items" | "even";
  item_ids: string[];
  shares: number | null;
  amount_cents: number;
  currency: string;
  provider: string;
  provider_ref: string | null;
  status: PaymentView["status"];
  locked_until: Date;
  bill_version: string;
  succeeded_at: Date | null;
  recorded_at: Date | null;
  record_status: string | null;
  local_payment_id: string | null;
  created_at: Date;
  /** computed: created/pending and lock not run out */
  active: boolean;
}

export interface BillRow {
  data: BillSnapshot;
  received_at: Date;
}

export async function expireStalePayments(sessionId: string, sql: Db = db()): Promise<void> {
  await sql`
    update payments set status = 'expired'
    where session_id = ${sessionId} and status in ('created', 'pending') and locked_until <= now()`;
}

export async function sessionPayments(sessionId: string, sql: Db = db()): Promise<PaymentRow[]> {
  return sql<PaymentRow[]>`
    select *, (status in ('created', 'pending') and locked_until > now()) as active
    from payments where session_id = ${sessionId} order by created_at, id`;
}

export async function sessionBill(sessionId: string, sql: Db = db()): Promise<BillRow | null> {
  const [row] = await sql<BillRow[]>`
    select data, received_at from bill_snapshots where session_id = ${sessionId}`;
  return row ?? null;
}

export function paymentView(p: PaymentRow): PaymentView {
  return {
    paymentId: p.id,
    mode: p.mode,
    status: p.status,
    amountCents: p.amount_cents,
    itemIds: p.item_ids,
    deviceId: p.device_id ?? "00000000-0000-0000-0000-000000000000",
    createdAt: p.created_at.toISOString(),
  };
}

/**
 * The bill as the next payment must see it: the latest snapshot plus every
 * cloud payment the snapshot does not show yet (in progress, succeeded but
 * not recorded, recorded after the snapshot was taken). Lines of those
 * payments count as paid, so two phones can never be charged for the same
 * thing.
 */
export function effectiveBill(bill: BillRow, payments: PaymentRow[]) {
  const billPaymentIds = new Set(bill.data.payments.map((p) => p.id));
  const notYetOnBill = (p: PaymentRow) =>
    p.active ||
    p.status === "succeeded" ||
    (p.status === "recorded" &&
      !(p.local_payment_id && billPaymentIds.has(p.local_payment_id)) &&
      !(p.recorded_at && bill.received_at > p.recorded_at));
  const counted = payments.filter(notYetOnBill);

  const paidBy = new Map<string, string>();
  for (const p of counted) if (p.mode === "items") for (const id of p.item_ids) paidBy.set(id, p.id);

  const lines: BillLine[] = bill.data.lines.map((l) =>
    l.paid_by_payment_id === null && paidBy.has(l.id) ? { ...l, paid_by_payment_id: paidBy.get(l.id)! } : l,
  );
  const extra: BillPayment[] = counted.map((p) => ({
    id: p.id,
    // as the bridge records them (same kinds as the modes)
    kind: p.mode,
    amount: p.amount_cents / 100,
    method: "online",
    createdAt: p.created_at.toISOString(),
  }));
  const active = payments.filter((p) => p.active);
  const fullInProgress = active.some((p) => p.mode === "full");
  const locked = new Set<string>(Array.from(paidBy.keys()));
  if (fullInProgress) for (const l of bill.data.lines) if (l.paid_by_payment_id === null) locked.add(l.id);
  // lines the snapshot already shows as paid are not "locked", just paid
  for (const l of bill.data.lines) if (l.paid_by_payment_id !== null) locked.delete(l.id);

  return {
    order: bill.data.order,
    lines,
    payments: [...bill.data.payments, ...extra],
    lockedItemIds: Array.from(locked).sort(),
    anyActive: active.length > 0,
    fullInProgress,
  };
}

function computeAmount(body: CreatePaymentBody, eff: ReturnType<typeof effectiveBill>): number {
  if (eff.fullInProgress) throw new ApiError("items_locked", "Il conto è già in pagamento da un altro telefono");
  switch (body.mode) {
    case "full":
      if (eff.anyActive) throw new ApiError("items_locked", "Un altro pagamento è in corso");
      return Math.max(remainingBalanceCents(eff.order, eff.payments), 0);
    case "items": {
      const ids = Array.from(new Set(body.itemIds.map((i) => i.toLowerCase())));
      const byId = new Map(eff.lines.map((l) => [l.id, l]));
      if (ids.some((id) => !byId.has(id))) throw new ApiError("invalid", "Riga non presente nel conto");
      const locked = new Set(eff.lockedItemIds);
      if (ids.some((id) => locked.has(id))) {
        throw new ApiError("items_locked", "Alcune righe sono già in pagamento");
      }
      if (ids.some((id) => byId.get(id)!.paid_by_payment_id !== null)) {
        throw new ApiError("nothing_to_pay", "Alcune righe sono già pagate");
      }
      body.itemIds = ids;
      return previewItemsPaymentCents(eff.order, eff.lines, eff.payments, ids);
    }
    case "even":
      return previewEvenShareCents(eff.order, eff.payments, evenSharesLeft(eff.payments, body.shares));
  }
}

function describe(label: string, body: CreatePaymentBody): string {
  if (body.mode === "full") return `Tavolo ${label} — conto`;
  if (body.mode === "even") return `Tavolo ${label} — quota alla romana (${body.shares})`;
  return `Tavolo ${label} — ${body.itemIds.length} ${body.itemIds.length === 1 ? "riga" : "righe"}`;
}

export async function createPayment(guest: Guest, body: CreatePaymentBody): Promise<CreatePaymentResponse> {
  const sql = db();
  const { settings } = await requireModule(sql);
  if (!settings.payModes[body.mode]) {
    throw new ApiError("payment_mode_disabled", "Questo modo di pagamento non è attivo");
  }
  const provider = activeProvider();

  const created = await sql.begin(async (tx) => {
    const session = await lockActiveSession(tx, guest.session.id);
    await expireStalePayments(session.id, tx);
    const bill = await sessionBill(session.id, tx);
    if (!bill) throw new ApiError("nothing_to_pay", "Il conto non è ancora disponibile");
    const eff = effectiveBill(bill, await sessionPayments(session.id, tx));
    const amountCents = computeAmount(body, eff);
    if (amountCents <= 0) throw new ApiError("nothing_to_pay", "Non c'è niente da pagare");
    const [row] = await tx<{ id: string }[]>`
      insert into payments (session_id, device_id, mode, item_ids, shares, amount_cents,
        currency, provider, status, locked_until, bill_version)
      values (${session.id}, ${guest.device.id}, ${body.mode},
        ${uuids(tx, body.mode === "items" ? body.itemIds : [])},
        ${body.mode === "even" ? body.shares : null}, ${amountCents}, ${settings.currency},
        ${provider.name}, 'created',
        now() + make_interval(mins => ${PAYMENT_LOCK_MINUTES}), ${bill.data.version})
      returning id`;
    return { id: row!.id, amountCents, label: session.table_label };
  });

  let checkout;
  try {
    checkout = await provider.createCheckout({
      paymentId: created.id,
      amountCents: created.amountCents,
      currency: settings.currency,
      description: describe(created.label, body),
      returnUrl: `${env.publicUrl()}/pay/return/${created.id}`,
      cancelUrl: `${env.publicUrl()}/pay/cancel/${created.id}`,
    });
  } catch (e) {
    console.error("[tavola] createCheckout failed", e);
    await sql`update payments set status = 'failed' where id = ${created.id} and status = 'created'`;
    throw new ApiError("payment_failed", "Pagamento non avviato, riprova");
  }
  await sql`
    update payments set provider_ref = ${checkout.providerRef}, status = 'pending'
    where id = ${created.id} and status = 'created'`;
  return { paymentId: created.id, amountCents: created.amountCents, redirectUrl: checkout.redirectUrl };
}

export async function getPayment(guest: Guest, paymentId: string): Promise<PaymentView> {
  const sql = db();
  await expireStalePayments(guest.session.id, sql);
  const [row] = await sql<PaymentRow[]>`
    select *, (status in ('created', 'pending') and locked_until > now()) as active
    from payments where id = ${paymentId} and session_id = ${guest.session.id}`;
  if (!row) throw new ApiError("not_found", "Pagamento non trovato");
  return paymentView(row);
}

export type WebhookOutcome = "ok" | "invalid" | "retry";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Apply a provider webhook. Status only moves forward:
 * created/pending → succeeded | failed | canceled. A late "succeeded" also
 * wins over expired/failed/canceled: the provider took the money, so it is
 * never dropped (a mismatch is the bridge's to flag). A repeat changes nothing.
 *
 * The payment is found by provider_ref, or — when the webhook beats the
 * provider_ref write (or that write failed) — by our own payment id echoed
 * in the event, filling provider_ref in. A valid "succeeded" that still
 * matches nothing answers "retry" (503) so the provider sends it again.
 */
export async function processWebhook(providerName: string, req: Request): Promise<WebhookOutcome> {
  const provider: PaymentProvider | null = providerForWebhook(providerName);
  if (!provider) return "invalid";
  const event = await provider.parseWebhook(req);
  if (!event) return "invalid";
  const paymentId = event.paymentId && UUID_RE.test(event.paymentId) ? event.paymentId : null;
  const sql = db();
  const updated = await sql`
    update payments set
      status = ${event.status},
      provider_ref = coalesce(provider_ref, ${event.providerRef}),
      succeeded_at = case when ${event.status} = 'succeeded' then now() else succeeded_at end
    where provider = ${provider.name}
      and (provider_ref = ${event.providerRef}
           or (provider_ref is null and id = ${paymentId}::uuid))
      and (
        (${event.status} = 'succeeded' and status in ('created', 'pending', 'expired', 'failed', 'canceled'))
        or (${event.status} in ('failed', 'canceled') and status in ('created', 'pending'))
      )`;
  if (updated.count > 0 || event.status !== "succeeded") return "ok";
  // nothing moved: a repeat (already succeeded/recorded) is fine, an unknown
  // payment is not — the money was taken, so make the provider retry
  const [known] = await sql`
    select 1 from payments
    where provider = ${provider.name}
      and (provider_ref = ${event.providerRef} or id = ${paymentId}::uuid)`;
  return known ? "ok" : "retry";
}
