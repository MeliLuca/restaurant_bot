// Server-only configuration. Read lazily (at call time) so tests can set
// process.env before the first request. Never NEXT_PUBLIC_.

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not set`);
  return v;
}

export const env = {
  databaseUrl: () => required("TAVOLA_DATABASE_URL"),
  cookieSecret: () => required("TAVOLA_COOKIE_SECRET"),
  bridgeToken: () => required("QR_BRIDGE_TOKEN"),
  bridgeSecret: () => required("QR_BRIDGE_SECRET"),
  /** No default: online payments stay off until a provider is named. */
  paymentProvider: () => process.env.QR_PAYMENT_PROVIDER || "",
  /** The mock provider lets anyone "pay" with a button: never in production. */
  mockPaymentsAllowed: () =>
    process.env.NODE_ENV !== "production" || process.env.QR_ALLOW_MOCK_PAYMENTS === "1",
  publicUrl: () => (process.env.TAVOLA_PUBLIC_URL || "http://localhost:3100").replace(/\/+$/, ""),
  /** Secure cookies whenever the public URL is https */
  secureCookies: () => (process.env.TAVOLA_PUBLIC_URL || "").startsWith("https://"),
};
