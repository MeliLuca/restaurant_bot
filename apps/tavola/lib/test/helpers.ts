import { execFileSync } from "node:child_process";
import path from "node:path";
import bill from "../../../../packages/qr-contracts/fixtures/bill.json";
import menu from "../../../../packages/qr-contracts/fixtures/menu.json";
import openTables from "../../../../packages/qr-contracts/fixtures/open-tables.json";
import settings from "../../../../packages/qr-contracts/fixtures/settings.json";
import { signBridgeBody } from "../bridge/auth";
import * as B from "../bridge/handlers";
import { closeDb, db } from "../db";
import { resetMenuCache } from "../snapshots";

// Test support (not a test file). Each test file gets its own database on the
// dev docker Postgres, so files can run in parallel and never touch the data
// sessions C and D use. No Postgres reachable → the DB tests are skipped.

/** test-only: responses are checked field by field (or parsed with zod) */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any;

export const fixtures = { bill, menu, openTables, settings };
export const TOKEN = openTables.tables[0]!.qrToken;
export const ORDER = openTables.tables[0]!.orderId;

const ADMIN_URL =
  process.env.TAVOLA_TEST_ADMIN_URL ?? "postgres://tavola:tavola@127.0.0.1:54400/tavola";

/**
 * Create (once) and migrate this file's database, synchronously so test files
 * can decide describe.skipIf at load time. false = Postgres not reachable.
 */
export function setupTestDb(name: string): boolean {
  const dbName = `tavola_test_${name}`;
  const url = new URL(ADMIN_URL);
  url.pathname = `/${dbName}`;
  const create = `
    const postgres = require("postgres");
    const sql = postgres(process.env.ADMIN_URL, { max: 1, onnotice: () => {}, connect_timeout: 3 });
    (async () => {
      const [x] = await sql\`select 1 from pg_database where datname = \${process.env.DB_NAME}\`;
      if (!x) await sql.unsafe("create database " + process.env.DB_NAME);
      await sql.end();
    })().catch((e) => { console.error(e.message); process.exit(1); });`;
  try {
    execFileSync(process.execPath, ["-e", create], {
      cwd: path.resolve(__dirname, "../.."),
      env: { ...process.env, ADMIN_URL, DB_NAME: dbName },
      stdio: "pipe",
    });
  } catch (e) {
    const msg = (e as { stderr?: Buffer }).stderr?.toString().trim() || (e as Error).message;
    console.warn(`[tavola tests] Postgres not reachable (${msg}); DB tests skipped. Run npm run db:up in apps/tavola.`);
    return false;
  }
  Object.assign(process.env, {
    TAVOLA_DATABASE_URL: url.toString(),
    TAVOLA_COOKIE_SECRET: "test-cookie-secret-0123456789abcdef",
    QR_BRIDGE_TOKEN: "test-bridge-token",
    QR_BRIDGE_SECRET: "test-bridge-secret",
    QR_PAYMENT_PROVIDER: "mock",
    TAVOLA_PUBLIC_URL: "http://localhost:3100",
    TAVOLA_DB_POOL: "4",
  });
  execFileSync(process.execPath, [path.resolve(__dirname, "../../db/migrate.cjs")], {
    env: process.env,
    stdio: "pipe",
  });
  return true;
}

export async function resetDb(): Promise<void> {
  resetMenuCache();
  await db()`truncate table_sessions, menu_snapshot, settings_snapshot, bridge_heartbeat,
    rate_limits cascade`;
}

export { closeDb };

// --- bridge ----------------------------------------------------------------------

export function bridgeRequest(
  route: string,
  body: unknown,
  opts: { token?: string; secret?: string; ts?: number; tamper?: (raw: string) => string } = {},
): Request {
  const raw = JSON.stringify(body);
  const ts = String(opts.ts ?? Date.now());
  const sig = signBridgeBody(ts, raw, opts.secret ?? process.env.QR_BRIDGE_SECRET!);
  return new Request(`http://localhost:3100/api/bridge/${route}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${opts.token ?? process.env.QR_BRIDGE_TOKEN}`,
      "x-bridge-timestamp": ts,
      "x-bridge-signature": sig,
    },
    body: opts.tamper ? opts.tamper(raw) : raw,
  });
}

const ROUTES = {
  settings: B.pushSettings,
  menu: B.pushMenu,
  sessions: B.pushSessions,
  bills: B.pushBills,
  pull: B.pull,
  ack: B.ack,
} as const;

export async function bridgeCall(route: keyof typeof ROUTES, body: unknown) {
  const res = await ROUTES[route](bridgeRequest(route, body));
  return { status: res.status, body: (await res.json()) as Loose };
}

/** settings + menu + the fixture table open + its bill */
export async function seed(overrides: { settings?: Partial<typeof settings> } = {}) {
  await bridgeCall("settings", { ...settings, ...overrides.settings });
  await bridgeCall("menu", menu);
  await bridgeCall("sessions", openTables);
  await bridgeCall("bills", { bills: [bill] });
}

// --- guests ----------------------------------------------------------------------

export interface Phone {
  cookie: string;
  deviceId: string;
  sessionId: string;
  label: string;
}

let ipCounter = 0;
/** a fresh fake IP per call, so the per-IP join limit does not bite other tests */
export const freshIp = () => `10.0.${Math.floor(++ipCounter / 250)}.${ipCounter % 250}`;

export function guestRequest(
  method: string,
  route: string,
  opts: { cookie?: string; body?: unknown; ip?: string; headers?: Record<string, string> } = {},
): Request {
  return new Request(`http://localhost:3100/api/s/${route}`, {
    method,
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": opts.ip ?? "10.9.9.9",
      ...(opts.cookie ? { cookie: opts.cookie } : {}),
      ...opts.headers,
    },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
}

export function cookieFrom(res: Response): string {
  const set = res.headers.get("set-cookie") ?? "";
  return set.split(";")[0]!;
}

export async function body(res: Response): Promise<Loose> {
  const t = await res.text();
  return t ? JSON.parse(t) : null;
}
