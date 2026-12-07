/**
 * Pure rules of the staff side of "Ordina dal tavolo" (no Supabase here, so
 * they are unit-tested on their own).
 */
import type { TFn } from "@/lib/i18n/use-translation";
import type { TranslationKey } from "@/lib/i18n/dictionaries";

/**
 * "Apri tavolo" (open a table with its covers so guests can order from the
 * QR) is paused at the user's request (2026-12-07): the button is hidden on
 * the phone table screen and in the desktop table dialog. Flip to true to
 * bring it back; nothing else changes.
 */
export const QR_OPEN_TABLE_ENABLED = false;

/** The bridge counts as offline after this long without contact */
export const BRIDGE_OFFLINE_AFTER_MS = 30_000;

export type BridgeState = "online" | "offline" | "never";

export function bridgeState(lastContactAt: string | null, now: number): BridgeState {
  if (!lastContactAt) return "never";
  const at = Date.parse(lastContactAt);
  if (Number.isNaN(at)) return "never";
  return now - at > BRIDGE_OFFLINE_AFTER_MS ? "offline" : "online";
}

/**
 * The link printed on a table: `public_url + "/t/" + qr_token`. Trailing
 * slashes on the public URL are dropped so "https://x.it/" doesn't print
 * "https://x.it//t/…". Null until a valid public URL is set.
 */
export function tableQrUrl(publicUrl: string | null, token: string): string | null {
  const base = normalizePublicUrl(publicUrl);
  return base ? `${base}/t/${token}` : null;
}

/**
 * The public URL as stored: trimmed, no trailing slash, http(s) only (the
 * database check is `^https?://`). Null = empty or not a usable URL.
 */
export function normalizePublicUrl(raw: string | null | undefined): string | null {
  const v = (raw ?? "").trim().replace(/\/+$/, "");
  if (!v) return null;
  try {
    const u = new URL(v);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    if (!u.hostname) return null;
  } catch {
    return null;
  }
  return v;
}

/** A fresh QR token: 32 hex chars of crypto randomness (128 bits) */
export function newQrToken(): string {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export interface PaymentLike {
  method: string;
  amount: number;
}

/** Sum of the payments taken online, in euro (0 = none) */
export function onlinePaidTotal(payments: PaymentLike[]): number {
  return payments
    .filter((p) => p.method === "online")
    .reduce((sum, p) => sum + p.amount, 0);
}

// ---------------------------------------------------------------------------
// Online payment locks (qr_payment_locks, copied by the bridge)
// ---------------------------------------------------------------------------

export interface PaymentLockRow {
  item_ids: string[];
  whole_bill: boolean;
  locked_until: string;
}

/** Thrown by the till when a guest is paying the same thing from the phone. */
export class OnlinePaymentLockedError extends Error {
  constructor(readonly minutes: number) {
    super(`A guest is paying this online; try again in ${minutes} min`);
    this.name = "OnlinePaymentLockedError";
  }
}

/**
 * Minutes until the lock frees what the till wants to charge, or 0 when it
 * may go ahead. `charge` = the lines of an items payment, or "all" for an
 * even share / checkout (anything on the bill).
 */
export function lockedMinutes(
  lock: PaymentLockRow | null,
  charge: string[] | "all",
  now: number,
): number {
  if (!lock) return 0;
  const left = new Date(lock.locked_until).getTime() - now;
  if (!(left > 0)) return 0;
  const hit =
    lock.whole_bill ||
    (charge === "all" ? lock.item_ids.length > 0 : charge.some((id) => lock.item_ids.includes(id)));
  return hit ? Math.max(1, Math.ceil(left / 60_000)) : 0;
}

/** The toast text for a failed till action: the online-lock case translated. */
export function tillErrorText(
  e: unknown,
  t: TFn,
  fallbackKey: TranslationKey,
): string {
  if (e instanceof OnlinePaymentLockedError) return t("qr.pos.lockedOnline", { min: e.minutes });
  return e instanceof Error ? e.message : t(fallbackKey);
}
