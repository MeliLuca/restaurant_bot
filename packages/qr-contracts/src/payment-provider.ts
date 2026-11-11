// ---------------------------------------------------------------------------
// PAYMENT PROVIDER — the seam where a real service plugs in later
// ---------------------------------------------------------------------------
// The guest app holds one implementation per provider under
// apps/tavola/lib/payments/<name>.ts and picks it by env QR_PAYMENT_PROVIDER
// (no default: unset = no online payments; "mock" only outside production). Stripe, SumUp, Satispay, Nexi… each become one file.
//
// Webhook: POST /api/payments/webhook/:provider → parseWebhook(). A null
// result (bad signature, unknown event) answers 400 and changes nothing. A
// valid "succeeded" for a payment we cannot find yet answers 503 so the
// provider retries instead of dropping money already taken. The
// status moves only forward: created → pending → succeeded | failed |
// canceled; a repeated webhook is a no-op.

export interface CreateCheckoutInput {
  /** the guest app's payment id; send it to the provider as metadata */
  paymentId: string;
  amountCents: number;
  /** ISO 4217 */
  currency: string;
  /** e.g. "Tavolo 12 — 3 piatti" */
  description: string;
  returnUrl: string;
  cancelUrl: string;
}

export interface CreateCheckoutResult {
  /** the provider's own id for this checkout/payment */
  providerRef: string;
  /** where to send the guest's browser */
  redirectUrl: string;
}

export interface WebhookEvent {
  providerRef: string;
  /** our payment id, echoed back from the checkout metadata. Lets a webhook
   * that beats the provider_ref write still find its payment. */
  paymentId?: string;
  status: "succeeded" | "failed" | "canceled";
}

export interface PaymentProvider {
  /** "mock", "stripe", … — stored on the payment and on order_payments.provider */
  readonly name: string;
  createCheckout(input: CreateCheckoutInput): Promise<CreateCheckoutResult>;
  /** null = not ours / signature invalid */
  parseWebhook(req: Request): Promise<WebhookEvent | null>;
  /** later; not called anywhere yet */
  refund?(providerRef: string, amountCents?: number): Promise<void>;
}
