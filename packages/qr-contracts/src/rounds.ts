import { z } from "zod";
import { Cents, IsoDate, MAX_LINE_QUANTITY, MAX_ROUND_LINES, QrToken, Uuid } from "./common";
import { PaymentMode } from "./snapshots";

// ---------------------------------------------------------------------------
// ROUNDS — a shared cart sent to the kitchen
// ---------------------------------------------------------------------------
// A guest line carries ids only: never a price, never a name the kitchen
// prints. The bridge re-reads everything from the local DB and prices it with
// unitPriceWithModifiers. Lines it cannot accept are rejected one by one; the
// rest of the round still goes out.

export const RoundLine = z.object({
  /** cart line id in the cloud DB */
  lineId: Uuid,
  menuItemId: Uuid,
  quantity: z.number().int().min(1).max(MAX_LINE_QUANTITY),
  /** must be among the dish's own ingredients */
  removedIngredientIds: z.array(Uuid).max(20),
  /** any available pantry ingredient not already in the dish */
  addedIngredientIds: z.array(Uuid).max(20),
  /** line_notes ids */
  noteIds: z.array(Uuid).max(10),
  /** device label shown to guests ("Telefono 2"); not printed */
  addedBy: z.string().max(40),
});
export type RoundLine = z.infer<typeof RoundLine>;

export const Round = z.object({
  roundId: Uuid,
  sessionId: Uuid,
  qrToken: QrToken,
  /** the local order the session was opened on */
  orderId: Uuid,
  createdAt: IsoDate,
  lines: z.array(RoundLine).min(1).max(MAX_ROUND_LINES),
});
export type Round = z.infer<typeof Round>;

export const RejectReason = z.enum([
  /** dish or added ingredient out of stock / not offered online */
  "unavailable",
  /** id not on the local menu at all */
  "unknown_item",
  /** variations switched off, or the dish does not allow them */
  "variations_not_allowed",
  /** the coperto is staff-only */
  "coperto",
  /** the order is no longer open (whole round) */
  "table_closed",
  /** module switched off (whole round) */
  "module_disabled",
  /** anything else malformed */
  "invalid",
]);
export type RejectReason = z.infer<typeof RejectReason>;

export const RoundLineResult = z.object({
  lineId: Uuid,
  status: z.enum(["accepted", "rejected"]),
  reason: RejectReason.optional(),
  /** order_items.id when accepted */
  orderItemId: Uuid.optional(),
});
export type RoundLineResult = z.infer<typeof RoundLineResult>;

export const RoundResult = z.object({
  roundId: Uuid,
  /** accepted = at least one line went to the kitchen */
  status: z.enum(["accepted", "rejected"]),
  /** whole-round reason when rejected */
  reason: RejectReason.optional(),
  lines: z.array(RoundLineResult),
  /** false: lines are on the bill but the comanda is held/failed (staff sees
   * the reprint popup); the guest still sees "In cucina" */
  printed: z.boolean(),
  appliedAt: IsoDate,
});
export type RoundResult = z.infer<typeof RoundResult>;

// ---------------------------------------------------------------------------
// PAYMENTS — online payments that succeeded, to record at the till
// ---------------------------------------------------------------------------

export const PaymentRecord = z.object({
  /** cloud payment id → order_payments.external_id (unique) */
  paymentId: Uuid,
  orderId: Uuid,
  mode: PaymentMode,
  /** mode "items": the order_items paid; otherwise [] */
  itemIds: z.array(Uuid),
  /** mode "even": head-count the share was computed for */
  shares: z.number().int().min(2).max(50).optional(),
  amountCents: Cents,
  provider: z.string().min(1),
  providerRef: z.string().min(1),
  succeededAt: IsoDate,
});
export type PaymentRecord = z.infer<typeof PaymentRecord>;

/**
 * Local recording rules (bridge):
 *  - mode "items" → kind "items", marks itemIds paid; "full"/"even" → kind
 *    "even", no lines marked;
 *  - always method "online", autoCheckout false (staff checks out);
 *  - the money was taken: if the bill changed meanwhile, record the amount
 *    anyway and answer "recorded_with_mismatch" — never drop a payment.
 */
export const PaymentAck = z.object({
  paymentId: Uuid,
  status: z.enum(["recorded", "recorded_with_mismatch", "failed"]),
  /** order_payments.id */
  localPaymentId: Uuid.optional(),
  message: z.string().max(500).optional(),
});
export type PaymentAck = z.infer<typeof PaymentAck>;
