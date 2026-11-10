import { createHmac, timingSafeEqual } from "node:crypto";
import { BRIDGE_MAX_SKEW_MS, bridgeSignedString } from "@rms/qr-contracts";
import { env } from "../env";
import { ApiError, parseJson, readText } from "../http";

// Every /api/bridge/* request (packages/qr-contracts/src/bridge-api.ts):
//   Authorization: Bearer <QR_BRIDGE_TOKEN>
//   X-Bridge-Timestamp: unix ms
//   X-Bridge-Signature: hex(HMAC-SHA256(QR_BRIDGE_SECRET, `${ts}.${rawBody}`))

/** the menu of a big restaurant runs to a few MB */
const MAX_BRIDGE_BODY = 20 * 1024 * 1024;

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function signBridgeBody(timestamp: string, rawBody: string, secret: string): string {
  return createHmac("sha256", secret).update(bridgeSignedString(timestamp, rawBody)).digest("hex");
}

/** Verify auth and return the parsed JSON body. */
export async function verifyBridgeRequest(req: Request, now = Date.now()): Promise<unknown> {
  const unauthorized = () => new ApiError("unauthorized", "unauthorized");
  const auth = req.headers.get("authorization") ?? "";
  if (!auth.startsWith("Bearer ") || !safeEqual(auth.slice(7), env.bridgeToken())) throw unauthorized();
  const ts = req.headers.get("x-bridge-timestamp") ?? "";
  if (!/^\d{1,16}$/.test(ts) || Math.abs(now - Number(ts)) > BRIDGE_MAX_SKEW_MS) throw unauthorized();
  const raw = await readText(req, MAX_BRIDGE_BODY);
  const sig = (req.headers.get("x-bridge-signature") ?? "").toLowerCase();
  if (!safeEqual(sig, signBridgeBody(ts, raw, env.bridgeSecret()))) throw unauthorized();
  return parseJson(raw);
}
