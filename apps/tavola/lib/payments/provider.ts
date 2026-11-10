// The seam where a real payment service plugs in: one file per provider under
// lib/payments/, picked by QR_PAYMENT_PROVIDER (see registry.ts).
export type {
  CreateCheckoutInput,
  CreateCheckoutResult,
  PaymentProvider,
  WebhookEvent,
} from "@rms/qr-contracts";
