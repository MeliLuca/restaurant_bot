import { Uuid } from "@rms/qr-contracts";
import { db } from "../db";
import { env } from "../env";
import { mockWebhookRequest } from "./mock";
import { processWebhook } from "./service";

// Server side of the mock provider's checkout page (/pay/mock/:paymentId).
// Works only while QR_PAYMENT_PROVIDER=mock, and never in production unless
// QR_ALLOW_MOCK_PAYMENTS=1.

export interface MockCheckout {
  id: string;
  amountCents: number;
  currency: string;
  status: string;
  tableLabel: string;
  providerRef: string | null;
}

export function mockEnabled(): boolean {
  return env.paymentProvider() === "mock" && env.mockPaymentsAllowed();
}

export async function loadMockCheckout(paymentId: string): Promise<MockCheckout | null> {
  if (!mockEnabled() || !Uuid.safeParse(paymentId).success) return null;
  const [row] = await db()<
    { id: string; amount_cents: number; currency: string; status: string; table_label: string; provider_ref: string | null }[]
  >`
    select p.id, p.amount_cents, p.currency, p.status, s.table_label, p.provider_ref
    from payments p join table_sessions s on s.id = p.session_id
    where p.id = ${paymentId} and p.provider = 'mock'`;
  if (!row) return null;
  return {
    id: row.id,
    amountCents: row.amount_cents,
    currency: row.currency,
    status: row.status,
    tableLabel: row.table_label,
    providerRef: row.provider_ref,
  };
}

/** What the mock "provider" does when the guest taps Paga / Rifiuta: send
 * itself a signed webhook through the normal webhook path. */
export async function completeMockCheckout(paymentId: string, outcome: "succeeded" | "canceled"): Promise<string> {
  const p = await loadMockCheckout(paymentId);
  if (p?.providerRef) await processWebhook("mock", mockWebhookRequest(p.providerRef, outcome, paymentId));
  const base = env.publicUrl();
  return outcome === "succeeded" ? `${base}/pay/return/${paymentId}` : `${base}/pay/cancel/${paymentId}`;
}

/** "/t/<qrToken>" of the table a payment belongs to, for the return/cancel
 * pages' "back to the table" link; "/" when unknown. */
export async function tablePathForPayment(paymentId: string): Promise<string> {
  if (!Uuid.safeParse(paymentId).success) return "/";
  const [row] = await db()<{ qr_token: string }[]>`
    select s.qr_token from payments p join table_sessions s on s.id = p.session_id
    where p.id = ${paymentId}`;
  return row ? `/t/${row.qr_token}` : "/";
}
