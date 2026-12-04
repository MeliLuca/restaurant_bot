// DB tests: need the local Supabase (skipped when it is not reachable).
// Data is created with fixed ids (test-helpers.ts) and deleted by id.

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { unitPriceWithModifiers } from "@/lib/money";
import { evenSharesLeft } from "@/lib/pos/bill-preview";
import { Bridge } from "./bridge";
import { CloudClient } from "./cloud";
import { startFakeCloud, type FakeCloud } from "./fake-cloud";
import { writePaymentLocks } from "./local";
import { processPayment } from "./payments";
import { buildBills, buildMenuSnapshot, loadOpenTables } from "./publish";
import { processRound } from "./rounds";
import {
  QR_TOKEN,
  SETTINGS_ON,
  T,
  cleanup,
  copertoItem,
  dbAvailable,
  fakePrint,
  line,
  lineId,
  must,
  paymentId,
  round,
  roundId,
  seed,
  testClient,
} from "./test-helpers";

const sb = testClient();
const available = dbAvailable();

async function orderItems(orderId = T.order) {
  const { data, error } = await sb
    .from("order_items")
    .select("id, menu_item_id, quantity, unit_price, notes, source, paid_by_payment_id, order_item_modifiers(name, price_adjustment, is_removal)")
    .eq("order_id", orderId)
    .order("created_at");
  if (error) throw new Error(error.message);
  return data as unknown as Array<{
    id: string;
    menu_item_id: string;
    quantity: number;
    unit_price: number;
    notes: string | null;
    source: string;
    paid_by_payment_id: string | null;
    order_item_modifiers: Array<{ name: string; price_adjustment: number; is_removal: boolean }>;
  }>;
}

describe.runIf(available)("bridge against the local DB", () => {
  let savedStatus: Record<string, unknown> | null = null;

  beforeAll(async () => {
    const { data } = await sb.from("qr_bridge_status").select("*").eq("id", true).maybeSingle();
    savedStatus = data;
  });
  beforeEach(() => seed(sb));
  afterAll(async () => {
    await cleanup(sb);
    if (savedStatus) {
      await sb
        .from("qr_bridge_status")
        .update({
          last_contact_at: savedStatus.last_contact_at as string | null,
          last_error: savedStatus.last_error as string | null,
          updated_at: savedStatus.updated_at as string,
        })
        .eq("id", true);
    }
  });

  // -------------------------------------------------------------------------
  describe("rounds", () => {
    it("prices from the DB only: a price sent by the phone is ignored", async () => {
      const print = fakePrint();
      const tampered = round(1, [
        {
          ...line(1, T.pizza, {
            quantity: 2,
            removedIngredientIds: [T.basilico],
            addedIngredientIds: [T.salame],
            noteIds: [T.benCotta, T.prima],
          }),
          // a manipulated client adds prices: the contract has no such field
          ...({ unitPrice: 0.01, price: 0, priceAdjustment: -5 } as object),
        },
      ]);
      const result = await processRound(sb, tampered, { settings: SETTINGS_ON, print: print.fn });
      expect(result?.status).toBe("accepted");
      expect(result?.printed).toBe(true);

      const qr = (await orderItems()).filter((i) => i.source === "qr");
      expect(qr).toHaveLength(1);
      const expected = unitPriceWithModifiers(8, [
        { priceAdjustment: 0, isRemoval: true, creditPrice: 0.5 },
        { priceAdjustment: 2, isRemoval: false },
      ]);
      expect(qr[0].unit_price).toBe(expected);
      expect(qr[0].unit_price).toBeGreaterThanOrEqual(8);
      expect(qr[0].quantity).toBe(2);
      // notes in the configured order (prima sorts first), comma-joined
      expect(qr[0].notes).toBe("zz-qrd prima, zz-qrd ben cotta");
      const mods = qr[0].order_item_modifiers.sort((a, b) => Number(b.is_removal) - Number(a.is_removal));
      expect(mods).toEqual([
        { name: "zz-qrd basilico", price_adjustment: 0, is_removal: true },
        { name: "zz-qrd salame", price_adjustment: 2, is_removal: false },
      ]);
      expect(result?.lines[0].orderItemId).toBe(qr[0].id);
      expect(print.calls).toEqual([{ orderId: T.order, ids: [qr[0].id] }]);

      // totals follow the new line (prices are IVA inclusa: the sum IS the total)
      const { data: order } = await sb.from("orders").select("total").eq("id", T.order).single();
      const all = await orderItems();
      const sum = all.reduce((s, i) => s + Math.round(i.unit_price * 100) * i.quantity, 0) / 100;
      expect(Number(order!.total)).toBe(sum);
    });

    it("rejects unavailable / unknown items one by one, sends the rest", async () => {
      const r = round(2, [
        line(1, T.drink),
        line(2, T.soldOut),
        line(3, T.truffleDish),
        line(4, T.hiddenItem),
        line(5, T.inHiddenCat),
        line(6, T.ghost),
        line(7, T.pizza, { addedIngredientIds: [T.tartufo] }),
      ]);
      const result = await processRound(sb, r, { settings: SETTINGS_ON, print: fakePrint().fn });
      expect(result?.status).toBe("accepted");
      expect(result?.lines.map((l) => [l.status, l.reason])).toEqual([
        ["accepted", undefined],
        ["rejected", "unavailable"],
        ["rejected", "unavailable"],
        ["rejected", "unavailable"],
        ["rejected", "unavailable"],
        ["rejected", "unknown_item"],
        ["rejected", "unavailable"],
      ]);
      const qr = (await orderItems()).filter((i) => i.source === "qr");
      expect(qr.map((i) => i.menu_item_id)).toEqual([T.drink]);
    });

    it("rejects the coperto (covers are staff-only)", async () => {
      const coperto = await copertoItem(sb);
      if (!coperto) return; // no coperto row in this DB
      const result = await processRound(
        sb,
        round(3, [line(1, coperto.id, { quantity: 5 })]),
        { settings: SETTINGS_ON, print: fakePrint().fn },
      );
      expect(result).toMatchObject({ status: "rejected", reason: "coperto", printed: false });
      expect(result?.lines[0]).toMatchObject({ status: "rejected", reason: "coperto" });
      const qr = (await orderItems()).filter((i) => i.source === "qr");
      expect(qr).toHaveLength(0);
    });

    it("rejects variations when switched off, or on a dish that allows none", async () => {
      const off = { ...SETTINGS_ON, allowVariations: false };
      const result = await processRound(
        sb,
        round(4, [
          line(1, T.pizza, { addedIngredientIds: [T.salame] }),
          line(2, T.pizza, { removedIngredientIds: [T.basilico] }),
          line(3, T.drink, { noteIds: [T.prima] }),
          line(4, T.pizza),
        ]),
        { settings: off, print: fakePrint().fn },
      );
      expect(result?.lines.map((l) => l.reason ?? l.status)).toEqual([
        "variations_not_allowed",
        "variations_not_allowed",
        "variations_not_allowed",
        "accepted",
      ]);

      const onDish = await processRound(
        sb,
        round(5, [line(1, T.drink, { addedIngredientIds: [T.salame] })]),
        { settings: SETTINGS_ON, print: fakePrint().fn },
      );
      expect(onDish).toMatchObject({ status: "rejected", reason: "variations_not_allowed" });
    });

    it("rejects removals not in the dish and additions already in it", async () => {
      const result = await processRound(
        sb,
        round(6, [
          line(1, T.pizza, { removedIngredientIds: [T.salame] }),
          line(2, T.pizza, { addedIngredientIds: [T.mozzarella] }),
          line(3, T.pizza, { addedIngredientIds: [T.ghost] }),
          line(4, T.pizza, { noteIds: [T.ghost] }),
          line(5, T.pizza, { addedIngredientIds: [T.acciughe, T.acciughe] }),
        ]),
        { settings: SETTINGS_ON, print: fakePrint().fn },
      );
      expect(result?.status).toBe("rejected");
      expect(result?.lines.every((l) => l.reason === "invalid")).toBe(true);
    });

    it("never applies a repeated round twice", async () => {
      const print = fakePrint();
      const r = round(7, [line(1, T.pizza), line(2, T.drink, { quantity: 3 })]);
      const first = await processRound(sb, r, { settings: SETTINGS_ON, print: print.fn });
      const again = await processRound(sb, r, { settings: SETTINGS_ON, print: print.fn });
      const third = await processRound(sb, structuredClone(r), { settings: SETTINGS_ON, print: print.fn });
      expect(again).toEqual(first);
      expect(third).toEqual(first);
      expect((await orderItems()).filter((i) => i.source === "qr")).toHaveLength(2);
      expect(print.calls).toHaveLength(1);
      const { data } = await sb.from("qr_applied_rounds").select("order_id").eq("round_id", roundId(7));
      expect(data).toEqual([{ order_id: T.order }]);
    });

    it("a crashed apply with nothing written is re-applied, never lost", async () => {
      const print = fakePrint();
      const r = round(8, [line(1, T.pizza)]);
      const stale = new Date(Date.now() - 3 * 60_000).toISOString();
      await sb.from("qr_applied_rounds").insert({
        round_id: roundId(8),
        order_id: T.order,
        result: { status: "applying", at: stale, lineIds: [lineId(1)] } as never,
      });
      // first look: nothing landed → claim dropped, no answer yet
      expect(await processRound(sb, r, { settings: SETTINGS_ON, print: print.fn })).toBeNull();
      // next pull: applied normally, printed once
      const res = await processRound(sb, r, { settings: SETTINGS_ON, print: print.fn });
      expect(res?.status).toBe("accepted");
      expect((await orderItems()).filter((i) => i.source === "qr")).toHaveLength(1);
      expect(print.calls).toHaveLength(1);
    });

    it("a crashed apply whose lines landed is answered accepted, not rejected", async () => {
      const print = fakePrint();
      const r = round(9, [line(1, T.pizza), line(2, T.drink)]);
      // as if the crash hit after the insert: line 1 is on the bill, line 2 not
      must(
        await sb.from("order_items").insert({
          id: lineId(1), order_id: T.order, menu_item_id: T.pizza, quantity: 1, unit_price: 8, source: "qr",
        }),
        "landed line",
      );
      const stale = new Date(Date.now() - 3 * 60_000).toISOString();
      await sb.from("qr_applied_rounds").insert({
        round_id: roundId(9),
        order_id: T.order,
        result: { status: "applying", at: stale, lineIds: [lineId(1), lineId(2)] } as never,
      });
      const res = await processRound(sb, r, { settings: SETTINGS_ON, print: print.fn });
      expect(res).toMatchObject({ status: "accepted", printed: false });
      expect(res?.lines).toEqual([
        { lineId: lineId(1), status: "accepted", orderItemId: lineId(1) },
        { lineId: lineId(2), status: "rejected", reason: "invalid" },
      ]);
      // never re-sent to the kitchen
      expect(print.calls).toHaveLength(0);
      expect((await orderItems()).filter((i) => i.source === "qr")).toHaveLength(1);
    });

    it("rejects the whole round on a closed table, module off, or a foreign QR", async () => {
      const closed = await processRound(
        sb,
        round(8, [line(1, T.pizza)], { orderId: T.closedOrder }),
        { settings: SETTINGS_ON, print: fakePrint().fn },
      );
      expect(closed).toMatchObject({ status: "rejected", reason: "table_closed" });
      expect(closed?.lines[0]).toMatchObject({ lineId: lineId(1), status: "rejected" });

      const off = await processRound(sb, round(9, [line(1, T.pizza)]), {
        settings: { ...SETTINGS_ON, enabled: false },
        print: fakePrint().fn,
      });
      expect(off).toMatchObject({ status: "rejected", reason: "module_disabled" });

      const foreign = await processRound(
        sb,
        round(10, [line(1, T.pizza)], { qrToken: "f".repeat(32) }),
        { settings: SETTINGS_ON, print: fakePrint().fn },
      );
      expect(foreign).toMatchObject({ status: "rejected", reason: "invalid" });
      expect((await orderItems()).filter((i) => i.source === "qr")).toHaveLength(0);
    });

    it("keeps the lines when printing fails and says printed:false", async () => {
      const result = await processRound(sb, round(11, [line(1, T.drink)]), {
        settings: SETTINGS_ON,
        print: fakePrint({ printed: false, retry: false }).fn,
      });
      expect(result).toMatchObject({ status: "accepted", printed: false });
      expect((await orderItems()).filter((i) => i.source === "qr")).toHaveLength(1);
    });

    it("answers a malformed round as invalid without touching the order", async () => {
      const bad = { ...round(12, [line(1, T.pizza, { quantity: 999 })]) };
      const result = await processRound(sb, bad, { settings: SETTINGS_ON, print: fakePrint().fn });
      expect(result).toMatchObject({ roundId: roundId(12), status: "rejected", reason: "invalid" });
      expect((await orderItems()).filter((i) => i.source === "qr")).toHaveLength(0);
    });
  });

  // -------------------------------------------------------------------------
  describe("payments", () => {
    async function payments() {
      const { data } = await sb
        .from("order_payments")
        .select("id, kind, amount, method, provider, provider_ref, external_id")
        .eq("order_id", T.order);
      return data ?? [];
    }

    it("records an items payment once, marks its lines, keeps the order open", async () => {
      const record = {
        paymentId: paymentId(1),
        orderId: T.order,
        mode: "items",
        itemIds: [T.staffLine],
        amountCents: 600, // 2 × 3.00, IVA inclusa
        provider: "mock",
        providerRef: "mock_1",
        succeededAt: "2026-11-10T19:40:00.000Z",
      };
      const ack = await processPayment(sb, record, { settings: SETTINGS_ON });
      expect(ack).toMatchObject({ paymentId: paymentId(1), status: "recorded" });
      const again = await processPayment(sb, record, { settings: SETTINGS_ON });
      expect(again).toEqual(ack);

      const rows = await payments();
      expect(rows).toEqual([
        {
          id: ack!.localPaymentId,
          kind: "items",
          amount: 6,
          method: "online",
          provider: "mock",
          provider_ref: "mock_1",
          external_id: paymentId(1),
        },
      ]);
      const staff = (await orderItems()).find((i) => i.id === T.staffLine);
      expect(staff?.paid_by_payment_id).toBe(ack!.localPaymentId);
      const { data: order } = await sb.from("orders").select("status").eq("id", T.order).single();
      expect(order?.status).toBe("open");
    });

    it("records the money even when the lines were paid meanwhile (mismatch)", async () => {
      // the till pays the line first
      const { data: till } = await sb
        .from("order_payments")
        .insert({ order_id: T.order, kind: "items", amount: 6 })
        .select("id")
        .single();
      await sb.from("order_items").update({ paid_by_payment_id: till!.id }).eq("id", T.staffLine);

      const ack = await processPayment(
        sb,
        {
          paymentId: paymentId(2),
          orderId: T.order,
          mode: "items",
          itemIds: [T.staffLine],
          amountCents: 600,
          provider: "mock",
          providerRef: "mock_2",
          succeededAt: "2026-11-10T19:41:00.000Z",
        },
        { settings: SETTINGS_ON },
      );
      expect(ack?.status).toBe("recorded_with_mismatch");
      expect(ack?.message).toMatch(/already paid/);
      const online = (await payments()).filter((p) => p.method === "online");
      expect(online).toHaveLength(1);
      expect(online[0].amount).toBe(6);
      // the line keeps its till payment
      const staff = (await orderItems()).find((i) => i.id === T.staffLine);
      expect(staff?.paid_by_payment_id).toBe(till!.id);
    });

    it("records full as kind full (not an even share) and flags a changed bill", async () => {
      const { data: order } = await sb.from("orders").select("total").eq("id", T.order).single();
      const totalCents = Math.round(Number(order!.total) * 100);

      const even = await processPayment(
        sb,
        {
          paymentId: paymentId(3),
          orderId: T.order,
          mode: "even",
          itemIds: [],
          shares: 2,
          amountCents: Math.ceil(totalCents / 2),
          provider: "mock",
          providerRef: "mock_3",
          succeededAt: "2026-11-10T19:42:00.000Z",
        },
        { settings: SETTINGS_ON },
      );
      expect(even?.status).toBe("recorded");

      // the waiter added something since the guest saw the bill: still recorded
      const full = await processPayment(
        sb,
        {
          paymentId: paymentId(4),
          orderId: T.order,
          mode: "full",
          itemIds: [],
          amountCents: 100,
          provider: "mock",
          providerRef: "mock_4",
          succeededAt: "2026-11-10T19:43:00.000Z",
        },
        { settings: { ...SETTINGS_ON, payModes: { full: false, items: true, even: true } } },
      );
      expect(full?.status).toBe("recorded_with_mismatch");
      expect(full?.message).toMatch(/switched off/);
      const rows = await payments();
      expect(rows.map((p) => [p.kind, p.method])).toEqual([
        ["even", "online"],
        ["full", "online"],
      ]);
      // only the real share counts toward an alla-romana split
      expect(evenSharesLeft(rows, 3)).toBe(2);
      const { data: after } = await sb.from("orders").select("status").eq("id", T.order).single();
      expect(after?.status).toBe("open");
    });

    it("fails (keeps it in the cloud) only when the order does not exist", async () => {
      const ack = await processPayment(
        sb,
        {
          paymentId: paymentId(5),
          orderId: T.ghost,
          mode: "full",
          itemIds: [],
          amountCents: 100,
          provider: "mock",
          providerRef: "mock_5",
          succeededAt: "2026-11-10T19:44:00.000Z",
        },
        { settings: SETTINGS_ON },
      );
      expect(ack?.status).toBe("failed");
    });
  });

  // -------------------------------------------------------------------------
  describe("payment locks", () => {
    it("copies the guest app's locks and replaces them each cycle", async () => {
      const until = new Date(Date.now() + 5 * 60_000).toISOString();
      await writePaymentLocks(sb, [{ orderId: T.order, itemIds: [lineId(1)], wholeBill: false, until }]);
      const { data } = await sb.from("qr_payment_locks").select("item_ids, whole_bill").eq("order_id", T.order).single();
      expect(data).toEqual({ item_ids: [lineId(1)], whole_bill: false });
      await writePaymentLocks(sb, [{ orderId: T.order, itemIds: [], wholeBill: true, until }]);
      const { data: again } = await sb.from("qr_payment_locks").select("whole_bill").eq("order_id", T.order).single();
      expect(again?.whole_bill).toBe(true);
      // gone from the guest app → gone here
      await writePaymentLocks(sb, []);
      const { data: none } = await sb.from("qr_payment_locks").select("order_id").eq("order_id", T.order);
      expect(none).toEqual([]);
    });
  });

  describe("publishers", () => {
    it("menu: online items only, no coperto, availability includes ingredients", async () => {
      const menu = await buildMenuSnapshot(sb);
      const ids = new Set(menu.items.map((i) => i.id));
      expect(ids.has(T.pizza)).toBe(true);
      expect(ids.has(T.hiddenItem)).toBe(false);
      expect(ids.has(T.inHiddenCat)).toBe(false);
      const coperto = await copertoItem(sb);
      if (coperto) expect(ids.has(coperto.id)).toBe(false);
      expect(menu.items.find((i) => i.id === T.soldOut)?.available).toBe(false);
      expect(menu.items.find((i) => i.id === T.truffleDish)?.available).toBe(false);
      expect(menu.items.find((i) => i.id === T.pizza)).toMatchObject({
        price: 8,
        available: true,
        allowsVariations: true,
        description: "Prova",
        ingredients: [
          { id: T.basilico, name: "zz-qrd basilico", price: 0.5 },
          { id: T.mozzarella, name: "zz-qrd mozzarella", price: 1.5 },
        ],
      });
      const pantry = new Set(menu.pantry.map((p) => p.id));
      expect(pantry.has(T.salame)).toBe(true);
      expect(pantry.has(T.tartufo)).toBe(false);
      expect(menu.notes.some((n) => n.id === T.prima)).toBe(true);
      expect(menu.categories.some((c) => c.id === T.catHidden)).toBe(false);
      // stable version, and it moves when the menu does
      expect((await buildMenuSnapshot(sb)).version).toBe(menu.version);
      await sb.from("menu_items").update({ price: 8.5 }).eq("id", T.pizza);
      expect((await buildMenuSnapshot(sb)).version).not.toBe(menu.version);
    });

    it("open tables: the open whole-table check, not closed ones", async () => {
      const tables = await loadOpenTables(sb);
      expect(tables.find((t) => t.orderId === T.order)).toMatchObject({
        qrToken: QR_TOKEN,
        tableId: T.table,
        tableLabel: "ZZQRD-1",
      });
      expect(tables.some((t) => t.orderId === T.closedOrder)).toBe(false);
    });

    it("bill: names, coperto flag, source, version follows changes", async () => {
      const [bill] = await buildBills(sb, [T.order]);
      const drink = bill.lines.find((l) => l.id === T.staffLine);
      expect(drink).toMatchObject({ name: "ZZ QR-D Bibita", quantity: 2, unit_price: 3, source: "staff", isCoperto: false });
      if (await copertoItem(sb)) {
        expect(bill.lines.find((l) => l.id === T.copertoLine)?.isCoperto).toBe(true);
      }
      const [same] = await buildBills(sb, [T.order]);
      expect(same.version).toBe(bill.version);
      await processRound(sb, round(13, [line(1, T.pizza)]), { settings: SETTINGS_ON, print: fakePrint().fn });
      const [changed] = await buildBills(sb, [T.order]);
      expect(changed.version).not.toBe(bill.version);
      expect(changed.lines.find((l) => l.source === "qr")?.name).toBe("ZZ QR-D Pizza");
    });
  });

  // -------------------------------------------------------------------------
  describe("full sync cycle against the fake cloud", () => {
    let fake: FakeCloud;
    beforeAll(async () => {
      fake = await startFakeCloud({ token: "t", secret: "s", port: 0 });
    });
    afterAll(() => fake.close());

    it("publishes, applies, acks, and re-sends an ack that did not get through", async () => {
      const cloud = new CloudClient({ baseUrl: fake.url, token: "t", secret: "s", backoffMs: 5, attempts: 2 });
      const print = fakePrint();
      const bridge = new Bridge({ sb, cloud, print: print.fn, loadSettings: async () => SETTINGS_ON });

      const first = await bridge.cycle();
      expect(first.error).toBeNull();
      expect(first.pushed.settings && first.pushed.menu).toBe(true);
      expect(fake.state.sessions.some((t) => t.qrToken === QR_TOKEN && t.orderId === T.order)).toBe(true);
      expect(fake.state.bills.get(T.order)?.lines.length).toBeGreaterThan(0);
      expect(fake.state.menu?.items.some((i) => i.id === T.pizza)).toBe(true);

      // nothing changed → nothing re-pushed (sessions included)
      const quiet = await bridge.cycle();
      expect(quiet.pushed).toEqual({ settings: false, menu: false, sessions: 0, bills: 0 });

      // a round and a payment arrive; the first ack is lost
      fake.enqueueRound(round(20, [line(1, T.pizza), line(2, T.soldOut)]) as never);
      fake.enqueuePayment({
        paymentId: paymentId(10),
        orderId: T.order,
        mode: "items",
        itemIds: [T.staffLine],
        amountCents: 600,
        provider: "mock",
        providerRef: "mock_10",
        succeededAt: "2026-11-10T19:45:00.000Z",
      });
      const callsBefore = fake.state.calls.length;
      // the ack call fails once (after the pull and apply went through)
      const origAck = cloud.ack.bind(cloud);
      let dropAck = true;
      cloud.ack = async (body) => {
        if (dropAck) {
          dropAck = false;
          throw new Error("ack lost");
        }
        return origAck(body);
      };
      const lost = await bridge.cycle();
      expect(lost.error).toMatch(/ack lost/);
      // the failure triggers a full re-publish next cycle (asserted below)
      expect(lost.rounds[0]).toMatchObject({ roundId: roundId(20), status: "accepted" });
      expect(fake.state.roundResults.size).toBe(0);
      expect(fake.state.calls.length).toBeGreaterThan(callsBefore);

      // next cycle: the cloud hands out the same round/payment again; they are
      // answered from what was stored, and the ack goes through
      const retry = await bridge.cycle();
      expect(retry.error).toBeNull();
      expect(retry.pushed.settings && retry.pushed.menu).toBe(true);
      expect(fake.state.roundResults.get(roundId(20))).toEqual(lost.rounds[0]);
      expect(fake.state.paymentAcks.get(paymentId(10))?.status).toBe("recorded");
      expect(fake.state.pendingRounds).toHaveLength(0);
      expect(fake.state.pendingPayments).toHaveLength(0);

      const qr = (await orderItems()).filter((i) => i.source === "qr");
      expect(qr).toHaveLength(1);
      expect(print.calls).toHaveLength(1);
      const { count } = await sb
        .from("order_payments")
        .select("id", { count: "exact", head: true })
        .eq("external_id", paymentId(10));
      expect(count).toBe(1);

      // the bill on the cloud shows the QR line and the online payment
      const bill = fake.state.bills.get(T.order)!;
      expect(bill.lines.some((l) => l.source === "qr")).toBe(true);
      expect(bill.payments.some((p) => p.method === "online")).toBe(true);

      // status row written
      const { data: status } = await sb.from("qr_bridge_status").select("last_contact_at, last_error").eq("id", true).single();
      expect(status?.last_error).toBeNull();
      expect(status?.last_contact_at).not.toBeNull();
    });

    it("survives the guest app being down and records the error", async () => {
      const cloud = new CloudClient({ baseUrl: "http://127.0.0.1:1", token: "t", secret: "s", attempts: 1 });
      const bridge = new Bridge({ sb, cloud, print: fakePrint().fn, loadSettings: async () => SETTINGS_ON });
      const report = await bridge.cycle();
      expect(report.ok).toBe(false);
      const { data: status } = await sb.from("qr_bridge_status").select("last_error").eq("id", true).single();
      expect(status?.last_error).toMatch(/settings/);
    });
  });
});
