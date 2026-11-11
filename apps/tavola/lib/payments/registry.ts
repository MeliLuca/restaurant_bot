import { env } from "../env";
import { mockProvider } from "./mock";
import type { PaymentProvider } from "./provider";

// Add a provider: write lib/payments/<name>.ts implementing PaymentProvider
// and list it here. Only the one named by QR_PAYMENT_PROVIDER is live: its
// webhook is the only one accepted.

const PROVIDERS: Record<string, PaymentProvider> = {
  mock: mockProvider,
};

function lookup(name: string): PaymentProvider | null {
  if (name === "mock" && !env.mockPaymentsAllowed()) return null;
  return PROVIDERS[name] ?? null;
}

export function activeProvider(): PaymentProvider {
  const name = env.paymentProvider();
  const p = lookup(name);
  if (!p) throw new Error(`Payment provider "${name}" is not configured or not allowed here`);
  return p;
}

/** The provider for a webhook path, only if it is the active one. */
export function providerForWebhook(name: string): PaymentProvider | null {
  return name !== "" && name === env.paymentProvider() ? lookup(name) : null;
}

/** True when online payments can actually be taken on this host. */
export function paymentsAvailable(): boolean {
  return lookup(env.paymentProvider()) !== null;
}
