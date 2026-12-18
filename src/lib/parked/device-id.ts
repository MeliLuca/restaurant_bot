const KEY = "rms-device-id";
let cached: string | null = null;

/** Stable per browser: who holds a resumed order. Not crypto.randomUUID, which
 * is missing on the plain-http LAN address the phones use. */
export function deviceId(): string {
  if (cached) return cached;
  cached = window.localStorage.getItem(KEY);
  if (!cached) {
    cached = `d-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(KEY, cached);
  }
  return cached;
}
