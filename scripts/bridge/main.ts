// QR-ordering bridge: the only process holding keys to both sides.
// Spec: docs/superpowers/specs/2026-11-10-qr-ordering-design.md
// Contracts: packages/qr-contracts (bridge-api.ts lists the sync cycle).
//
// Env (.env.local of the restaurant app):
//   NEXT_PUBLIC_SUPABASE_URL      local Supabase
//   SUPABASE_SERVICE_ROLE_KEY     local service key (never NEXT_PUBLIC_)
//   QR_GUEST_APP_URL              e.g. https://ordina.example.com
//   QR_BRIDGE_TOKEN / QR_BRIDGE_SECRET   shared with the guest app
//   QR_PRINT_URL                  default http://127.0.0.1:3000 (print API)

export async function main(): Promise<void> {
  throw new Error("bridge not implemented yet (session D)");
}
