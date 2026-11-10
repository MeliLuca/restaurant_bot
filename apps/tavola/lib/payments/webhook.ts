import { errorResponse, handle, json } from "../http";
import { processWebhook } from "./service";

/** POST /api/payments/webhook/:provider — 400 when not a valid webhook of the
 * active provider; otherwise 200, repeated deliveries included. */
export function webhook(req: Request, provider: string): Promise<Response> {
  return handle(async () => {
    const ok = await processWebhook(provider, req);
    return ok ? json({ ok: true }) : errorResponse("invalid", "Invalid webhook");
  });
}
