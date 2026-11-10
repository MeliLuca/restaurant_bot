/**
 * Pure rules of the staff side of "Ordina dal tavolo" (no Supabase here, so
 * they are unit-tested on their own).
 */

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
