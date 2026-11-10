import { z } from "zod";
import {
  Cents,
  Euros,
  GUEST_POLL_MS,
  IsoDate,
  MAX_LINE_QUANTITY,
  QrToken,
  Uuid,
} from "./common";
import { BillSnapshot, PaymentMode, SettingsSnapshot } from "./snapshots";
import { RejectReason } from "./rounds";

// ---------------------------------------------------------------------------
// GUEST BROWSER ⇄ GUEST APP — /api/s/*
// ---------------------------------------------------------------------------
// The browser never talks to any database. Identity is an httpOnly, signed,
// SameSite=Lax cookie `tavola_s` = (sessionId, deviceId), set by /api/s/join.
// A cookie for a closed session, or for another table's session, is ignored
// (the guest joins again from the QR). All errors use GuestError.
//
// Polling: GET /api/s/state every GUEST_POLL_MS; send If-None-Match with the
// last `etag` to get 304 when nothing changed.

export { GUEST_POLL_MS };

export const GuestErrorCode = z.enum([
  "unauthorized", // no/invalid cookie → rejoin from the QR
  "session_closed", // table closed by staff
  "module_disabled", // module switched off
  "not_found",
  "invalid",
  "rate_limited",
  "variations_disabled",
  "payment_mode_disabled",
  "items_locked", // lines already being paid from another phone
  "nothing_to_pay",
  "too_many_devices",
  "payment_failed",
]);
export type GuestErrorCode = z.infer<typeof GuestErrorCode>;

export const GuestError = z.object({
  error: z.object({ code: GuestErrorCode, message: z.string() }),
});
export type GuestError = z.infer<typeof GuestError>;

// --- join --------------------------------------------------------------------

/** POST /api/s/join  (from the /t/[qrToken] page) */
export const JoinBody = z.object({
  qrToken: QrToken,
  /** optional, shown next to the lines this phone adds */
  deviceName: z.string().trim().min(1).max(40).optional(),
});
export type JoinBody = z.infer<typeof JoinBody>;

/** 200 + Set-Cookie; or GuestError session_closed / module_disabled / not_found */
export const JoinResponse = z.object({
  sessionId: Uuid,
  deviceId: Uuid,
  deviceLabel: z.string(),
  tableLabel: z.string(),
});
export type JoinResponse = z.infer<typeof JoinResponse>;

// --- state (the one polled endpoint) ------------------------------------------

export const CartLineView = z.object({
  lineId: Uuid,
  menuItemId: Uuid,
  name: z.string(),
  quantity: z.number().int().min(1).max(MAX_LINE_QUANTITY),
  removed: z.array(z.object({ id: Uuid, name: z.string() })),
  added: z.array(z.object({ id: Uuid, name: z.string() })),
  notes: z.array(z.object({ id: Uuid, text: z.string() })),
  /** PREVIEW per unit (base + variations, same rules as the POS); the bridge
   * computes the real one */
  unitPrice: Euros,
  addedBy: z.object({ deviceId: Uuid, label: z.string() }),
  /** added from this phone */
  mine: z.boolean(),
});
export type CartLineView = z.infer<typeof CartLineView>;

export const RoundView = z.object({
  roundId: Uuid,
  status: z.enum(["pending", "accepted", "rejected"]),
  reason: RejectReason.optional(),
  createdAt: IsoDate,
  /** per line, once applied; names as sent */
  lines: z.array(
    z.object({
      lineId: Uuid,
      name: z.string(),
      quantity: z.number().int(),
      status: z.enum(["pending", "accepted", "rejected"]),
      reason: RejectReason.optional(),
    }),
  ),
});
export type RoundView = z.infer<typeof RoundView>;

export const PaymentStatus = z.enum([
  "created", // checkout being set up
  "pending", // guest is at the provider
  "succeeded", // provider confirmed (webhook)
  "recorded", // registered at the till by the bridge
  "failed",
  "canceled",
  "expired", // lock ran out before the guest paid
]);
export type PaymentStatus = z.infer<typeof PaymentStatus>;

export const PaymentView = z.object({
  paymentId: Uuid,
  mode: PaymentMode,
  status: PaymentStatus,
  amountCents: Cents,
  itemIds: z.array(Uuid),
  deviceId: Uuid,
  createdAt: IsoDate,
});
export type PaymentView = z.infer<typeof PaymentView>;

/** GET /api/s/state → 200 (or 304 with If-None-Match) */
export const StateResponse = z.object({
  etag: z.string(),
  session: z.object({
    sessionId: Uuid,
    tableLabel: z.string(),
    status: z.enum(["active", "closed"]),
    covers: z.number().int().nullable(),
  }),
  settings: SettingsSnapshot,
  /** current menu version; refetch /api/s/menu when it changes */
  menuVersion: z.string(),
  me: z.object({ deviceId: Uuid, label: z.string() }),
  cart: z.array(CartLineView),
  rounds: z.array(RoundView),
  /** null until the bridge pushed the first copy */
  bill: BillSnapshot.nullable(),
  /** order_items ids currently locked by a payment in progress */
  lockedItemIds: z.array(Uuid),
  payments: z.array(PaymentView),
  /** false when the bridge has not been heard from for > 30 s */
  restaurantOnline: z.boolean(),
});
export type StateResponse = z.infer<typeof StateResponse>;

/** GET /api/s/menu → MenuSnapshot. With allowVariations off, `pantry` and
 * `notes` are empty and every item has allowsVariations=false. */

// --- cart ----------------------------------------------------------------------

/** POST /api/s/cart → CartLineView. Same dish + same variations + same notes
 * from the same phone merges into the existing line (quantity adds up). */
export const AddCartLineBody = z.object({
  menuItemId: Uuid,
  quantity: z.number().int().min(1).max(MAX_LINE_QUANTITY),
  removedIngredientIds: z.array(Uuid).max(20).default([]),
  addedIngredientIds: z.array(Uuid).max(20).default([]),
  noteIds: z.array(Uuid).max(10).default([]),
});
export type AddCartLineBody = z.infer<typeof AddCartLineBody>;

/** PATCH /api/s/cart/:lineId → CartLineView; quantity 0 deletes (204).
 * Any phone of the table may change any line (shared cart). */
export const UpdateCartLineBody = z.object({
  quantity: z.number().int().min(0).max(MAX_LINE_QUANTITY),
});
export type UpdateCartLineBody = z.infer<typeof UpdateCartLineBody>;

/** DELETE /api/s/cart/:lineId → 204 */

// --- rounds --------------------------------------------------------------------

/** POST /api/s/rounds — body {} → RoundView (status pending). The whole
 * current cart becomes one round and the cart empties, atomically. Empty cart
 * → GuestError invalid. */

// --- payments ------------------------------------------------------------------

/** POST /api/s/payments */
export const CreatePaymentBody = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("full") }),
  z.object({ mode: z.literal("items"), itemIds: z.array(Uuid).min(1) }),
  /** one share of the remaining balance split `shares` ways */
  z.object({ mode: z.literal("even"), shares: z.number().int().min(2).max(50) }),
]);
export type CreatePaymentBody = z.infer<typeof CreatePaymentBody>;

/** Amount computed server-side from the latest bill with bill-preview:
 * full → remainingBalanceCents, items → previewItemsPaymentCents,
 * even → previewEvenShareCents(order, payments, shares − even shares paid). */
export const CreatePaymentResponse = z.object({
  paymentId: Uuid,
  amountCents: Cents,
  /** send the browser here (provider checkout, or /pay/mock/:id) */
  redirectUrl: z.string(),
});
export type CreatePaymentResponse = z.infer<typeof CreatePaymentResponse>;

/** GET /api/s/payments/:paymentId → PaymentView */

/** Provider return pages: /pay/return/:paymentId (polls the payment until it
 * leaves created/pending) and /pay/cancel/:paymentId. */
