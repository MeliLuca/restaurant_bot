// Test data for the bridge's DB tests. The local DB holds the restaurant's
// live data: everything here has a fixed id, and cleanup deletes exactly
// those ids (never a reset, never a pattern match on live rows).

import { spawnSync } from "node:child_process";
import path from "node:path";
import type { RoundLine, SettingsSnapshot } from "@rms/qr-contracts";
import { loadEnvFile } from "./config";
import { createLocalClient, type Sb } from "./local";

loadEnvFile(path.resolve(__dirname, "../../.env.local"));

const id = (n: number) => `d0d0d0d0-0000-4000-8000-${String(n).padStart(12, "0")}`;

export const T = {
  catVisible: id(1),
  catHidden: id(2),
  // ingredients
  mozzarella: id(11), // in the pizza, 1.50
  basilico: id(12), // in the pizza, 0.50
  salame: id(13), // pantry, 2.00
  tartufo: id(14), // pantry, OUT of stock, 3.00
  acciughe: id(15), // pantry, 1.00
  // menu items
  pizza: id(21), // 8.00, variations allowed, mozzarella + basilico
  drink: id(22), // 3.00, no variations
  soldOut: id(23), // is_available false
  truffleDish: id(24), // its own ingredient (tartufo) is out
  hiddenItem: id(25), // visible_online false
  inHiddenCat: id(26), // category not visible online
  // notes
  benCotta: id(31),
  prima: id(32),
  // tables / orders
  table: id(41),
  tableClosed: id(42),
  order: id(51),
  closedOrder: id(52),
  copertoLine: id(61),
  staffLine: id(62),
  // a known non-existent menu item
  ghost: id(99),
};
export const QR_TOKEN = "d0d0d0d0d0d0400080000000000000a1";
export const QR_TOKEN_CLOSED = "d0d0d0d0d0d0400080000000000000a2";

/** Round / payment ids used by the tests (also cleaned up) */
export const roundId = (n: number) => `d0d0d0d0-0000-4000-9000-${String(n).padStart(12, "0")}`;
export const lineId = (n: number) => `d0d0d0d0-0000-4000-a000-${String(n).padStart(12, "0")}`;
export const paymentId = (n: number) => `d0d0d0d0-0000-4000-b000-${String(n).padStart(12, "0")}`;
const ROUND_IDS = Array.from({ length: 60 }, (_, i) => roundId(i + 1));
const PAYMENT_IDS = Array.from({ length: 30 }, (_, i) => paymentId(i + 1));

export const SETTINGS_ON: SettingsSnapshot = {
  enabled: true,
  allowVariations: true,
  payModes: { full: true, items: true, even: true },
  currency: "EUR",
  taxRate: 0.08,
  updatedAt: "2026-11-10T00:00:00.000Z",
};

export function testClient(): Sb {
  return createLocalClient(
    process.env.BRIDGE_SUPABASE_URL || "http://127.0.0.1:54321",
    process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
  );
}

/**
 * true when the local Supabase answers with the QR migration applied.
 * Synchronous (a child process), because describe.runIf needs the answer
 * while the file is being collected.
 */
export function dbAvailable(): boolean {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return false;
  const url = `${process.env.BRIDGE_SUPABASE_URL || "http://127.0.0.1:54321"}/rest/v1/qr_applied_rounds?select=round_id&limit=1`;
  const probe = spawnSync(
    process.execPath,
    [
      "-e",
      "fetch(process.argv[1],{headers:{apikey:process.argv[2],Authorization:'Bearer '+process.argv[2]},signal:AbortSignal.timeout(3000)}).then(r=>process.exit(r.ok?0:1),()=>process.exit(1))",
      url,
      key,
    ],
    { timeout: 5000 },
  );
  return probe.status === 0;
}

export function must<T extends { error: { message: string } | null }>(res: T, what: string): T {
  if (res.error) throw new Error(`${what}: ${res.error.message}`);
  return res;
}

export async function cleanup(sb: Sb): Promise<void> {
  const orders = [T.order, T.closedOrder];
  must(await sb.from("qr_applied_rounds").delete().in("round_id", ROUND_IDS), "rounds");
  must(await sb.from("qr_applied_rounds").delete().in("order_id", orders), "rounds by order");
  must(await sb.from("print_jobs").delete().in("order_id", orders), "print_jobs");
  must(await sb.from("qr_payment_locks").delete().in("order_id", orders), "locks");
  // payments first: order_items.paid_by_payment_id points at them
  must(await sb.from("order_items").update({ paid_by_payment_id: null }).in("order_id", orders), "unpay");
  must(await sb.from("order_payments").delete().in("order_id", orders), "payments");
  must(await sb.from("order_payments").delete().in("external_id", PAYMENT_IDS), "payments by ext");
  must(await sb.from("order_items").delete().in("order_id", orders), "items");
  must(await sb.from("orders").delete().in("id", orders), "orders");
  must(await sb.from("tables").delete().in("id", [T.table, T.tableClosed]), "tables");
  const items = [T.pizza, T.drink, T.soldOut, T.truffleDish, T.hiddenItem, T.inHiddenCat];
  must(await sb.from("menu_item_ingredients").delete().in("menu_item_id", items), "mii");
  must(await sb.from("menu_items").delete().in("id", items), "menu_items");
  must(
    await sb
      .from("ingredients")
      .delete()
      .in("id", [T.mozzarella, T.basilico, T.salame, T.tartufo, T.acciughe]),
    "ingredients",
  );
  must(await sb.from("line_notes").delete().in("id", [T.benCotta, T.prima]), "notes");
  must(await sb.from("categories").delete().in("id", [T.catVisible, T.catHidden]), "categories");
}

/** The live coperto row (at most one may exist), or null. */
export async function copertoItem(sb: Sb): Promise<{ id: string; price: number } | null> {
  const { data } = await sb.from("menu_items").select("id, price").eq("is_coperto", true).maybeSingle();
  return data ? { id: data.id, price: Number(data.price) } : null;
}

export async function seed(sb: Sb): Promise<void> {
  await cleanup(sb);
  must(
    await sb.from("categories").insert([
      { id: T.catVisible, name: "ZZ QR-D visibile", sort_order: 9001, visible_online: true },
      { id: T.catHidden, name: "ZZ QR-D nascosta", sort_order: 9002, visible_online: false },
    ]),
    "categories",
  );
  must(
    await sb.from("ingredients").insert([
      { id: T.mozzarella, name: "zz-qrd mozzarella", price: 1.5, is_available: true },
      { id: T.basilico, name: "zz-qrd basilico", price: 0.5, is_available: true },
      { id: T.salame, name: "zz-qrd salame", price: 2, is_available: true },
      { id: T.tartufo, name: "zz-qrd tartufo", price: 3, is_available: false },
      { id: T.acciughe, name: "zz-qrd acciughe", price: 1, is_available: true },
    ]),
    "ingredients",
  );
  const item = (
    itemId: string,
    name: string,
    price: number,
    extra: Record<string, unknown> = {},
  ) => ({
    id: itemId,
    name,
    price,
    category_id: T.catVisible,
    sort_order: 1,
    is_available: true,
    allows_variations: false,
    visible_online: true,
    ...extra,
  });
  must(
    await sb.from("menu_items").insert([
      item(T.pizza, "ZZ QR-D Pizza", 8, { allows_variations: true, description: "Prova" }),
      item(T.drink, "ZZ QR-D Bibita", 3),
      item(T.soldOut, "ZZ QR-D Esaurito", 5, { is_available: false }),
      item(T.truffleDish, "ZZ QR-D Tartufata", 12, { allows_variations: true }),
      item(T.hiddenItem, "ZZ QR-D Non online", 4, { visible_online: false }),
      item(T.inHiddenCat, "ZZ QR-D Categoria nascosta", 4, { category_id: T.catHidden }),
    ]),
    "menu_items",
  );
  must(
    await sb.from("menu_item_ingredients").insert([
      { menu_item_id: T.pizza, ingredient_id: T.mozzarella },
      { menu_item_id: T.pizza, ingredient_id: T.basilico },
      { menu_item_id: T.truffleDish, ingredient_id: T.tartufo },
    ]),
    "mii",
  );
  must(
    await sb.from("line_notes").insert([
      { id: T.benCotta, name: "zz-qrd ben cotta", sort_order: 9001 },
      { id: T.prima, name: "zz-qrd prima", sort_order: 9000 },
    ]),
    "notes",
  );
  must(
    await sb.from("tables").insert([
      { id: T.table, name: "ZZQRD-1", capacity: 4, qr_token: QR_TOKEN },
      { id: T.tableClosed, name: "ZZQRD-2", capacity: 4, qr_token: QR_TOKEN_CLOSED },
    ]),
    "tables",
  );
  must(
    await sb.from("orders").insert([
      // same keys on every row: a bulk insert sends null for missing ones
      { id: T.order, table_id: T.table, tax_rate: 0.08, covers: 2, status: "open", closed_at: null },
      {
        id: T.closedOrder,
        table_id: T.tableClosed,
        tax_rate: 0.08,
        covers: 2,
        status: "paid",
        closed_at: new Date().toISOString(),
      },
    ]),
    "orders",
  );
  // a staff line already on the bill, plus the covers (as the staff opens it)
  const coperto = await copertoItem(sb);
  const lines = [
    {
      id: T.staffLine,
      order_id: T.order,
      menu_item_id: T.drink,
      quantity: 2,
      unit_price: 3,
      source: "staff" as const,
    },
    ...(coperto
      ? [
          {
            id: T.copertoLine,
            order_id: T.order,
            menu_item_id: coperto.id,
            quantity: 2,
            unit_price: coperto.price,
            source: "staff" as const,
          },
        ]
      : []),
  ];
  must(await sb.from("order_items").insert(lines), "order_items");
  const { recomputeOrderTotals } = await import("@/lib/orders/server-ops");
  await recomputeOrderTotals(sb, T.order);
}

export function line(n: number, menuItemId: string, extra: Partial<RoundLine> = {}): RoundLine {
  return {
    lineId: lineId(n),
    menuItemId,
    quantity: 1,
    removedIngredientIds: [],
    addedIngredientIds: [],
    noteIds: [],
    addedBy: "Telefono 1",
    ...extra,
  };
}

export function round(n: number, lines: RoundLine[], extra: Record<string, unknown> = {}) {
  return {
    roundId: roundId(n),
    sessionId: "d0d0d0d0-0000-4000-c000-000000000001",
    qrToken: QR_TOKEN,
    orderId: T.order,
    createdAt: "2026-11-10T19:30:00.000+01:00",
    lines,
    ...extra,
  };
}

/** A print function that records calls and answers what it is told. */
export function fakePrint(outcome = { printed: true, retry: false }) {
  const calls: Array<{ orderId: string; ids: string[] }> = [];
  const fn = async (orderId: string, ids: string[]) => {
    calls.push({ orderId, ids });
    return outcome;
  };
  return { fn, calls };
}
