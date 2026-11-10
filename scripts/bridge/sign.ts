import { createHmac, timingSafeEqual } from "node:crypto";
import { BRIDGE_MAX_SKEW_MS, bridgeSignedString } from "@rms/qr-contracts";

/** hex(HMAC-SHA256(secret, `${timestamp}.${rawBody}`)) — see bridge-api.ts */
export function signBody(secret: string, timestamp: string, rawBody: string): string {
  return createHmac("sha256", secret)
    .update(bridgeSignedString(timestamp, rawBody))
    .digest("hex");
}

export function bridgeHeaders(
  token: string,
  secret: string,
  rawBody: string,
  now = Date.now(),
): Record<string, string> {
  const ts = String(now);
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
    "X-Bridge-Timestamp": ts,
    "X-Bridge-Signature": signBody(secret, ts, rawBody),
  };
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/** The guest app's side of the check (used by the fake cloud and tests). */
export function verifyBridgeRequest(
  headers: { authorization?: string; timestamp?: string; signature?: string },
  rawBody: string,
  token: string,
  secret: string,
  now = Date.now(),
): boolean {
  const { authorization, timestamp, signature } = headers;
  if (!authorization || !timestamp || !signature) return false;
  if (!safeEqual(authorization, `Bearer ${token}`)) return false;
  if (!/^\d+$/.test(timestamp)) return false;
  if (Math.abs(now - Number(timestamp)) > BRIDGE_MAX_SKEW_MS) return false;
  return safeEqual(signature.toLowerCase(), signBody(secret, timestamp, rawBody));
}
