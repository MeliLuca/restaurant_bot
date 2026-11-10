import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

/** Read KEY=value lines of an env file into process.env (existing vars win). */
export function loadEnvFile(file: string): void {
  if (!existsSync(file)) return;
  for (const raw of readFileSync(file, "utf8").split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

export interface BridgeConfig {
  supabaseUrl: string;
  serviceKey: string;
  guestAppUrl: string;
  bridgeToken: string;
  bridgeSecret: string;
  printUrl: string;
  pollMs: number;
}

export function loadConfig(root = path.resolve(__dirname, "../..")): BridgeConfig {
  loadEnvFile(path.join(root, ".env.local"));
  const env = process.env;
  const missing = [
    "SUPABASE_SERVICE_ROLE_KEY",
    "QR_GUEST_APP_URL",
    "QR_BRIDGE_TOKEN",
    "QR_BRIDGE_SECRET",
  ].filter((k) => !env[k]);
  if (missing.length) throw new Error(`missing env: ${missing.join(", ")}`);
  return {
    // The bridge runs on the same machine as Supabase: loopback by default, so
    // a LAN address change in NEXT_PUBLIC_SUPABASE_URL can't cut it off.
    supabaseUrl: env.BRIDGE_SUPABASE_URL || "http://127.0.0.1:54321",
    serviceKey: env.SUPABASE_SERVICE_ROLE_KEY!,
    guestAppUrl: env.QR_GUEST_APP_URL!.replace(/\/+$/, ""),
    bridgeToken: env.QR_BRIDGE_TOKEN!,
    bridgeSecret: env.QR_BRIDGE_SECRET!,
    printUrl: (env.QR_PRINT_URL || "http://127.0.0.1:3000").replace(/\/+$/, ""),
    pollMs: Number(env.QR_BRIDGE_POLL_MS) || 0,
  };
}
