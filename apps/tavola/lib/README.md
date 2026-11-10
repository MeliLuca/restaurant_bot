Server-side code of the guest app (session B). Never imported by client/ or
components/. Contracts: packages/qr-contracts.

  env.ts, db.ts        config (lazy) and the postgres pool (TAVOLA_DATABASE_URL)
  http.ts              GuestError responses (code → HTTP status), body parsing, client IP
  cookie.ts            signed httpOnly `tavola_s` = sessionId.deviceId.hmac
  guest-auth.ts        cookie → session + device; session row lock for writers
  snapshots.ts         settings / menu (cached per version) / heartbeat; module switch
  rate-limit.ts        fixed one-minute windows in rate_limits
  cart.ts              line validation against the menu, PREVIEW price, views
  guest/handlers.ts    /api/s/* (join, state, menu, cart, rounds, payments)
  payments/            PaymentProvider (provider.ts), mock, registry, amounts + locks
                       (service.ts), webhook, mock checkout page support
  bridge/              /api/bridge/* auth (Bearer + HMAC + skew) and handlers
  test/helpers.ts      per-file test DB on the docker Postgres, fixtures, signed requests

Pricing previews import the restaurant's pure modules, never copies:
  @/lib/money, @/lib/pos/variation-selection, @/lib/pos/bill-preview

Try it without the restaurant: scripts/fake-bridge.ts (see its header).
