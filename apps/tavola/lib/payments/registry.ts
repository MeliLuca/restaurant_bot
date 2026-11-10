import { env } from "../env";
import { mockProvider } from "./mock";
import type { PaymentProvider } from "./provider";

// Add a provider: write lib/payments/<name>.ts implementing PaymentProvider
// and list it here. Only the one named by QR_PAYMENT_PROVIDER is live: its
// webhook is the only one accepted.

const PROVIDERS: Record<string, PaymentProvider> = {
  mock: mockProvider,
};

export function activeProvider(): PaymentProvider {
  const name = env.paymentProvider();
  const p = PROVIDERS[name];
  if (!p) throw new Error(`Unknown QR_PAYMENT_PROVIDER "${name}"`);
  return p;
}

/** The provider for a webhook path, only if it is the active one. */
export function providerForWebhook(name: string): PaymentProvider | null {
  return name === env.paymentProvider() ? (PROVIDERS[name] ?? null) : null;
}
