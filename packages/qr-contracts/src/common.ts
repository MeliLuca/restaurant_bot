import { z } from "zod";

/**
 * Money rule for every contract in this package:
 *  - bill amounts (prices, totals, payments already taken) are EUROS with two
 *    decimals, exactly as the local DB stores them, so src/lib/money.ts and
 *    src/lib/pos/bill-preview.ts run on them unchanged;
 *  - an amount about to be CHARGED online is integer CENTS, which is what
 *    bill-preview returns. Field names say which: `...Cents` is cents.
 */
export const Euros = z.number().finite().nonnegative();
export const Cents = z.number().int().nonnegative();

export const Uuid = z.string().uuid();
/** tables.qr_token: 32 lowercase hex chars */
export const QrToken = z.string().regex(/^[0-9a-f]{32}$/);
export const IsoDate = z.string().datetime({ offset: true });

/** Highest quantity a guest may put on one cart line */
export const MAX_LINE_QUANTITY = 20;
/** Most lines in one round sent to the kitchen */
export const MAX_ROUND_LINES = 40;
/** Most phones joined to one table session */
export const MAX_DEVICES_PER_SESSION = 12;
/** Most rounds one session may send per minute */
export const MAX_ROUNDS_PER_MINUTE = 3;
/** How long lines picked for an online payment stay locked */
export const PAYMENT_LOCK_MINUTES = 10;
/** A round still pending after this long tells the guest to call a waiter */
export const ROUND_PENDING_WARN_SECONDS = 30;
/** Guest phones re-read /api/s/state this often */
export const GUEST_POLL_MS = 2500;
/** The bridge runs one sync cycle this often */
export const BRIDGE_POLL_MS = 2000;
