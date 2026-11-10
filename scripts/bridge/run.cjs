// Entry point of the QR-ordering bridge (runs inside the restaurant).
// Started by `./rms start`; standalone: `node scripts/bridge/run.cjs`.
// Loads TypeScript through jiti with the app's "@/…" alias, like the print
// tests do, so the bridge imports src/lib modules directly.
const path = require("node:path");

// supabase-js on Node 18 needs a WebSocket global even if realtime is unused
if (typeof globalThis.WebSocket === "undefined") {
  globalThis.WebSocket = class {
    constructor() {
      throw new Error("realtime is not used by the bridge");
    }
  };
}

const root = path.resolve(__dirname, "../..");
const jiti = require("jiti")(__filename, {
  alias: {
    "@": path.join(root, "src"),
    "@rms/qr-contracts": path.join(root, "packages/qr-contracts/src/index.ts"),
  },
});

jiti("./main.ts").main().catch((e) => {
  console.error("[bridge] fatal:", e);
  process.exit(1);
});
