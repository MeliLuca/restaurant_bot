import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "./env";

// Guest identity: `tavola_s` = "<sessionId>.<deviceId>.<sig>", sig =
// base64url(HMAC-SHA256(TAVOLA_COOKIE_SECRET, "<sessionId>.<deviceId>")).
// httpOnly + SameSite=Lax; Secure when the public URL is https.

export const COOKIE_NAME = "tavola_s";
const MAX_AGE_SECONDS = 12 * 60 * 60;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface GuestIdentity {
  sessionId: string;
  deviceId: string;
}

function sign(payload: string): string {
  return createHmac("sha256", env.cookieSecret()).update(payload).digest("base64url");
}

export function encodeCookieValue(id: GuestIdentity): string {
  const payload = `${id.sessionId}.${id.deviceId}`;
  return `${payload}.${sign(payload)}`;
}

export function decodeCookieValue(value: string | undefined | null): GuestIdentity | null {
  if (!value) return null;
  const parts = value.split(".");
  if (parts.length !== 3) return null;
  const [sessionId, deviceId, sig] = parts as [string, string, string];
  if (!UUID.test(sessionId) || !UUID.test(deviceId)) return null;
  const expected = Buffer.from(sign(`${sessionId}.${deviceId}`));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  return { sessionId: sessionId.toLowerCase(), deviceId: deviceId.toLowerCase() };
}

export function readCookie(req: Request, name = COOKIE_NAME): string | null {
  const header = req.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    if (part.slice(0, i).trim() === name) {
      try {
        return decodeURIComponent(part.slice(i + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function identityFromRequest(req: Request): GuestIdentity | null {
  return decodeCookieValue(readCookie(req));
}

export function setCookieHeader(id: GuestIdentity): string {
  const attrs = [
    `${COOKIE_NAME}=${encodeCookieValue(id)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${MAX_AGE_SECONDS}`,
  ];
  if (env.secureCookies()) attrs.push("Secure");
  return attrs.join("; ");
}
