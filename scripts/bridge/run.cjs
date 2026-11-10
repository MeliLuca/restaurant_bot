// Entry point of the QR-ordering bridge (runs inside the restaurant).
// Started by `./rms start`; standalone: `node scripts/bridge/run.cjs`.
// `node scripts/bridge/run.cjs fake-cloud` serves the in-memory guest-app
// stand-in on 127.0.0.1:3199 instead (dev/tests).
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

const entry =
  process.argv[2] === "fake-cloud"
    ? jiti("./fake-cloud.ts").serveFromCli()
    : jiti("./main.ts").main();
entry.catch((e) => {
  console.error("[bridge] fatal:", e);
  process.exit(1);
});
