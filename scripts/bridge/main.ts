// QR-ordering bridge: the only process holding keys to both sides.
// Spec: docs/superpowers/specs/2026-11-10-qr-ordering-design.md
// Contracts: packages/qr-contracts (bridge-api.ts lists the sync cycle).
//
// Env (.env.local of the restaurant app):
//   SUPABASE_SERVICE_ROLE_KEY     local service key (never NEXT_PUBLIC_)
//   BRIDGE_SUPABASE_URL           default http://127.0.0.1:54321 (same machine)
//   QR_GUEST_APP_URL              e.g. https://ordina.example.com
//   QR_BRIDGE_TOKEN / QR_BRIDGE_SECRET   shared with the guest app
//   QR_PRINT_URL                  default http://127.0.0.1:3001 (print API dello sviluppo;
//                                 la produzione ./rms prod è su :3000)
//   QR_BRIDGE_POLL_MS             optional, default BRIDGE_POLL_MS (2 s)
//
// The bridge only connects OUT: to the guest app over HTTPS, to the local
// Supabase and to the local print API. It opens no port.

import { Bridge } from "./bridge";
import { CloudClient } from "./cloud";
import { loadConfig } from "./config";
import { createLocalClient } from "./local";
import { httpPrinter } from "./print";
import { log } from "./util";

export async function main(): Promise<void> {
  const config = loadConfig();
  const sb = createLocalClient(config.supabaseUrl, config.serviceKey);
  const cloud = new CloudClient({
    baseUrl: config.guestAppUrl,
    token: config.bridgeToken,
    secret: config.bridgeSecret,
  });
  const bridge = new Bridge({
    sb,
    cloud,
    print: httpPrinter(config.printUrl),
    pollMs: config.pollMs,
  });

  const stop = () => {
    log("stopping");
    bridge.stop();
    setTimeout(() => process.exit(0), 3000).unref();
  };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
  // a stray rejection must never take the bridge down mid-service
  process.on("unhandledRejection", (e) => log("unhandled rejection:", e));

  log(`started → guest app ${config.guestAppUrl}, print ${config.printUrl}`);
  await bridge.run();
}
