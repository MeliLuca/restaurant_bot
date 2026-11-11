import { errorResponse, handle, json } from "../http";
import { processWebhook } from "./service";

/** POST /api/payments/webhook/:provider — 400 when not a valid webhook of the
 * active provider; 503 when a success can't be matched yet (the provider
 * retries); otherwise 200, repeated deliveries included. */
export function webhook(req: Request, provider: string): Promise<Response> {
  return handle(async () => {
    const outcome = await processWebhook(provider, req);
    if (outcome === "invalid") return errorResponse("invalid", "Invalid webhook");
    if (outcome === "retry") return json({ error: { code: "invalid", message: "Payment not found yet" } }, 503);
    return json({ ok: true });
  });
}
