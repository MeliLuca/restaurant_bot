import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { env } from "../env";
import type { PaymentProvider, WebhookEvent } from "./provider";

// Development provider: the "checkout" is our own page /pay/mock/:paymentId
// with "Paga" / "Rifiuta". Its webhook is signed like a real one (HMAC of the
// body in x-mock-signature) so the same webhook path is exercised.

const SIGNATURE_HEADER = "x-mock-signature";

function key(): string {
  return `mock-provider:${env.cookieSecret()}`;
}

export function signMockBody(body: string): string {
  return createHmac("sha256", key()).update(body).digest("hex");
}

/** Build the webhook request the mock provider would send. */
export function mockWebhookRequest(
  providerRef: string,
  status: WebhookEvent["status"],
  paymentId?: string,
): Request {
  const body = JSON.stringify({ providerRef, status, ...(paymentId ? { paymentId } : {}) });
  return new Request(`${env.publicUrl()}/api/payments/webhook/mock`, {
    method: "POST",
    headers: { "content-type": "application/json", [SIGNATURE_HEADER]: signMockBody(body) },
    body,
  });
}

export const mockProvider: PaymentProvider = {
  name: "mock",
  async createCheckout(input) {
    return {
      providerRef: `mock_${randomBytes(8).toString("hex")}`,
      redirectUrl: `${env.publicUrl()}/pay/mock/${input.paymentId}`,
    };
  },
  async parseWebhook(req) {
    const body = await req.text();
    const sig = req.headers.get(SIGNATURE_HEADER) ?? "";
    const expected = Buffer.from(signMockBody(body));
    const given = Buffer.from(sig);
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
    try {
      const v = JSON.parse(body) as { providerRef?: unknown; status?: unknown; paymentId?: unknown };
      if (typeof v.providerRef !== "string" || !v.providerRef) return null;
      if (v.status !== "succeeded" && v.status !== "failed" && v.status !== "canceled") return null;
      const paymentId = typeof v.paymentId === "string" ? v.paymentId : undefined;
      return { providerRef: v.providerRef, status: v.status, ...(paymentId ? { paymentId } : {}) };
    } catch {
      return null;
    }
  },
};
