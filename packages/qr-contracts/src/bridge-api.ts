import { z } from "zod";
import {
  BillSnapshot,
  MenuSnapshot,
  OpenTable,
  SettingsSnapshot,
} from "./snapshots";
import { PaymentAck, PaymentRecord, Round, RoundResult } from "./rounds";
import { IsoDate, Uuid } from "./common";

// ---------------------------------------------------------------------------
// BRIDGE ⇄ GUEST APP — HTTPS, always initiated by the bridge (outbound only)
// ---------------------------------------------------------------------------
//
// Auth on every /api/bridge/* request (all POST, JSON body):
//   Authorization:       Bearer <QR_BRIDGE_TOKEN>
//   X-Bridge-Timestamp:  unix milliseconds, as a decimal string
//   X-Bridge-Signature:  hex(HMAC-SHA256(QR_BRIDGE_SECRET, bridgeSignedString(ts, rawBody)))
// The app rejects (401 "unauthorized") a wrong token, a bad signature, or a
// timestamp more than BRIDGE_MAX_SKEW_MS away from its clock. Both secrets
// live only in env vars: .env.local on the restaurant side, the host's env on
// the cloud side. Never NEXT_PUBLIC_.
//
// One sync cycle (every BRIDGE_POLL_MS), in this order:
//   1. settings  (only when changed, and on start)
//   2. menu      (when changed, on start, and every 5 min)
//   3. sessions  (every cycle: the full open-table list)
//   4. bills     (only the bills whose version changed; all of them on start)
//   5. pull      → rounds + payments to apply locally
//   6. ack       → results of what was applied (also re-sent until 200)
// Every endpoint is idempotent: re-sending the same body is harmless.

export const BRIDGE_MAX_SKEW_MS = 5 * 60 * 1000;

export function bridgeSignedString(timestamp: string, rawBody: string): string {
  return `${timestamp}.${rawBody}`;
}

export const BridgeOk = z.object({ ok: z.literal(true) });
export type BridgeOk = z.infer<typeof BridgeOk>;

/** POST /api/bridge/settings */
export const PushSettingsBody = SettingsSnapshot;
/** POST /api/bridge/menu */
export const PushMenuBody = MenuSnapshot;

/** POST /api/bridge/sessions */
export const PushSessionsBody = z.object({ tables: z.array(OpenTable) });
export type PushSessionsBody = z.infer<typeof PushSessionsBody>;
export const PushSessionsResponse = z.object({
  ok: z.literal(true),
  opened: z.number().int(),
  closed: z.number().int(),
});

/** POST /api/bridge/bills */
export const PushBillsBody = z.object({ bills: z.array(BillSnapshot) });
export type PushBillsBody = z.infer<typeof PushBillsBody>;

/** POST /api/bridge/pull — body {} */
/** An online payment in progress on an order: the till must not charge it. */
export const PaymentLock = z.object({
  orderId: Uuid,
  /** lines picked by "items" payments in progress */
  itemIds: z.array(Uuid),
  /** a "full" or "even" payment is in progress: the whole bill is locked */
  wholeBill: z.boolean(),
  /** latest lock expiry among those payments */
  until: IsoDate,
});
export type PaymentLock = z.infer<typeof PaymentLock>;

export const PullResponse = z.object({
  /** pending rounds, oldest first; at most 20 per pull */
  rounds: z.array(Round),
  /** succeeded payments not yet recorded locally, oldest first */
  payments: z.array(PaymentRecord),
  /** every active payment lock, one per order (the full set: the bridge
   * replaces its local copy with it) */
  locks: z.array(PaymentLock).default([]),
  /** guest app clock, for skew diagnostics */
  serverTime: z.string(),
});
export type PullResponse = z.infer<typeof PullResponse>;

/** POST /api/bridge/ack */
export const AckBody = z.object({
  rounds: z.array(RoundResult),
  payments: z.array(PaymentAck),
});
export type AckBody = z.infer<typeof AckBody>;
