Server-side code of the guest app (session B): db access, cookies, cart,
rounds, bill, settings enforcement, rate limits, /api/bridge/* handlers,
payments (lib/payments/provider.ts = re-export of PaymentProvider + mock).
Pricing previews MUST import the restaurant's pure modules:
  @/lib/money, @/lib/pos/variation-selection, @/lib/pos/bill-preview
