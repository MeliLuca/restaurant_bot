/**
 * Fake restaurant bridge: pushes the contract fixtures to a running Tavola and
 * (by default) keeps playing the restaurant, so the guest UI can be tried
 * against the real backend without the restaurant app.
 *
 *   npx vite-node apps/tavola/scripts/fake-bridge.ts            # push + loop
 *   npx vite-node apps/tavola/scripts/fake-bridge.ts -- --once  # push once
 *   npx vite-node apps/tavola/scripts/fake-bridge.ts -- --close # close table 12
 *
 * Loop (every BRIDGE_POLL_MS): re-sends the open table, pulls rounds and
 * payments, accepts every line of an available dish (rejects the rest as
 * "unavailable"), adds accepted lines to the bill, records payments on it,
 * acks, and pushes the bill when it changed. Prices here are approximate
 * (base + additions, no taper): the real bridge prices with
 * unitPriceWithModifiers.
 *
 * Reads TAVOLA_PUBLIC_URL, QR_BRIDGE_TOKEN, QR_BRIDGE_SECRET from the
 * environment or apps/tavola/.env.local. The table is at
 *   <TAVOLA_PUBLIC_URL>/t/3f9a0c1d2e4b5a6978c0d1e2f3a4b5c6
 */
import { createHmac, randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  BRIDGE_POLL_MS,
  PullResponse,
  bridgeSignedString,
  type AckBody,
  type BillSnapshot,
  type MenuSnapshot,
  type PaymentAck,
  type RoundResult,
} from "../../../packages/qr-contracts/src";
import billFixture from "../../../packages/qr-contracts/fixtures/bill.json";
import menuFixture from "../../../packages/qr-contracts/fixtures/menu.json";
import openTables from "../../../packages/qr-contracts/fixtures/open-tables.json";
import settings from "../../../packages/qr-contracts/fixtures/settings.json";

function loadEnvFile(file: string) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m && process.env[m[1]!] === undefined) process.env[m[1]!] = m[2]!.replace(/^["']|["']$/g, "");
  }
}
loadEnvFile(path.resolve(__dirname, "../.env.local"));

const BASE = (process.env.TAVOLA_PUBLIC_URL || "http://localhost:3100").replace(/\/+$/, "");
const TOKEN = process.env.QR_BRIDGE_TOKEN || "";
const SECRET = process.env.QR_BRIDGE_SECRET || "";
if (!TOKEN || !SECRET) throw new Error("QR_BRIDGE_TOKEN / QR_BRIDGE_SECRET not set");

const args = new Set(process.argv.slice(2));
const menu = menuFixture as MenuSnapshot;
const bill: BillSnapshot = structuredClone(billFixture) as BillSnapshot;
let billVersion = 1;

async function call<T = unknown>(route: string, body: unknown): Promise<T> {
  const raw = JSON.stringify(body);
  const ts = String(Date.now());
  const sig = createHmac("sha256", SECRET).update(bridgeSignedString(ts, raw)).digest("hex");
  const res = await fetch(`${BASE}/api/bridge/${route}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${TOKEN}`,
      "x-bridge-timestamp": ts,
      "x-bridge-signature": sig,
    },
    body: raw,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${route} → ${res.status} ${text}`);
  return JSON.parse(text) as T;
}

function recomputeTotals() {
  const sub = bill.lines.reduce((s, l) => s + Math.round(l.unit_price * 100) * l.quantity, 0);
  // prices are IVA inclusa: the sum is the total, IVA carved out of it
  const rate = bill.order.tax_rate;
  const tax = Math.round((sub * rate) / (1 + rate));
  bill.order = { ...bill.order, subtotal: (sub - tax) / 100, tax: tax / 100, total: sub / 100 };
  bill.version = `fake-bill-${++billVersion}`;
}

function applyRounds(pulled: PullResponse): RoundResult[] {
  return pulled.rounds.map((round) => {
    const lines = round.lines.map((l) => {
      const item = menu.items.find((i) => i.id === l.menuItemId);
      if (!item) return { lineId: l.lineId, status: "rejected" as const, reason: "unknown_item" as const };
      if (!item.available) return { lineId: l.lineId, status: "rejected" as const, reason: "unavailable" as const };
      const added = l.addedIngredientIds.map((id) => menu.pantry.find((p) => p.id === id)!).filter(Boolean);
      const orderItemId = randomUUID();
      bill.lines.push({
        id: orderItemId,
        name: item.name,
        quantity: l.quantity,
        unit_price: (Math.round(item.price * 100) + added.reduce((s, a) => s + Math.round(a.price * 100), 0)) / 100,
        paid_by_payment_id: null,
        fraction_of: null,
        modifiers: [
          ...l.removedIngredientIds.map((id) => ({
            name: item.ingredients.find((i) => i.id === id)?.name ?? "?",
            isRemoval: true,
          })),
          ...added.map((a) => ({ name: a.name, isRemoval: false })),
        ],
        notes: l.noteIds.map((id) => menu.notes.find((n) => n.id === id)?.text).filter(Boolean).join(", ") || null,
        source: "qr",
        isCoperto: false,
        createdAt: new Date().toISOString(),
      });
      return { lineId: l.lineId, status: "accepted" as const, orderItemId };
    });
    const accepted = lines.some((l) => l.status === "accepted");
    console.log(`round ${round.roundId.slice(0, 8)}: ${lines.filter((l) => l.status === "accepted").length}/${lines.length} accepted`);
    return {
      roundId: round.roundId,
      status: accepted ? "accepted" : "rejected",
      ...(accepted ? {} : { reason: "unavailable" as const }),
      lines,
      printed: true,
      appliedAt: new Date().toISOString(),
    };
  });
}

function applyPayments(pulled: PullResponse): PaymentAck[] {
  return pulled.payments.map((p) => {
    const localId = randomUUID();
    if (p.mode === "items") {
      for (const l of bill.lines) if (p.itemIds.includes(l.id) && !l.paid_by_payment_id) l.paid_by_payment_id = localId;
    }
    bill.payments.push({
      id: localId,
      kind: p.mode === "items" ? "items" : "even",
      amount: p.amountCents / 100,
      method: "online",
      createdAt: new Date().toISOString(),
    });
    console.log(`payment ${p.paymentId.slice(0, 8)}: ${p.mode} €${(p.amountCents / 100).toFixed(2)} recorded`);
    return { paymentId: p.paymentId, status: "recorded", localPaymentId: localId };
  });
}

async function cycle() {
  await call("sessions", openTables);
  const pulled = PullResponse.parse(await call("pull", {}));
  if (pulled.rounds.length === 0 && pulled.payments.length === 0) return;
  const ack: AckBody = { rounds: applyRounds(pulled), payments: applyPayments(pulled) };
  recomputeTotals();
  await call("bills", { bills: [bill] });
  await call("ack", ack);
}

async function main() {
  if (args.has("--close")) {
    console.log(await call("sessions", { tables: [] }));
    return;
  }
  await call("settings", { ...settings, updatedAt: new Date().toISOString() });
  await call("menu", menu);
  console.log("sessions", await call("sessions", openTables));
  await call("bills", { bills: [bill] });
  console.log(`pushed fixtures → open ${BASE}/t/${openTables.tables[0]!.qrToken}`);
  if (args.has("--once")) return;
  console.log(`looping every ${BRIDGE_POLL_MS} ms (Ctrl+C to stop)`);
  for (;;) {
    try {
      await cycle();
    } catch (e) {
      console.error((e as Error).message);
    }
    await new Promise((r) => setTimeout(r, BRIDGE_POLL_MS));
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
