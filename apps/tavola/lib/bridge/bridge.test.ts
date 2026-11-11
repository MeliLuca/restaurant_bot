import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { BRIDGE_MAX_SKEW_MS, JoinResponse, PullResponse, StateResponse } from "@rms/qr-contracts";
import { db } from "../db";
import * as G from "../guest/handlers";
import {
  body,
  bridgeCall,
  bridgeRequest,
  closeDb,
  cookieFrom,
  fixtures,
  freshIp,
  guestRequest,
  resetDb,
  seed,
  setupTestDb,
  TOKEN,
  ORDER,
} from "../test/helpers";
import * as B from "./handlers";

const available = setupTestDb("bridge");

const BIRRA = "bf02cf88-e4a8-57e4-8235-bd7e1f35e624";
const MARGHERITA = "480da9ef-c710-59fd-bf74-dd63464c2dbf";
const T12 = fixtures.openTables.tables[0]!;
const T13 = {
  ...T12,
  qrToken: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
  tableId: "11111111-1111-4111-8111-111111111111",
  tableLabel: "13",
  orderId: "22222222-2222-4222-8222-222222222222",
};

async function phone(token = TOKEN) {
  const res = await G.join(guestRequest("POST", "join", { body: { qrToken: token }, ip: freshIp() }));
  const b = JoinResponse.parse(await body(res));
  return { cookie: cookieFrom(res), ...b };
}

describe.skipIf(!available)("bridge API", () => {
  beforeEach(resetDb);
  afterAll(closeDb);

  describe("auth", () => {
    it("accepts a correct request and records the heartbeat", async () => {
      const res = await B.pushSettings(bridgeRequest("settings", fixtures.settings));
      expect(res.status).toBe(200);
      expect(await body(res)).toEqual({ ok: true });
      const [hb] = await db()`select last_seen_at from bridge_heartbeat`;
      expect(hb).toBeTruthy();
    });

    it.each([
      ["wrong token", { token: "nope" }],
      ["wrong secret", { secret: "nope" }],
      ["old timestamp", { ts: Date.now() - BRIDGE_MAX_SKEW_MS - 1000 }],
      ["future timestamp", { ts: Date.now() + BRIDGE_MAX_SKEW_MS + 1000 }],
      ["body changed after signing", { tamper: (raw: string) => raw.replace('"enabled":true', '"enabled":false') }],
    ])("rejects %s with 401", async (_n, opts) => {
      const res = await B.pushSettings(bridgeRequest("settings", fixtures.settings, opts));
      expect(res.status).toBe(401);
      expect((await body(res)).error.code).toBe("unauthorized");
      expect(await db()`select 1 from settings_snapshot`).toHaveLength(0);
      expect(await db()`select 1 from bridge_heartbeat`).toHaveLength(0);
    });

    it("rejects missing headers and an invalid body", async () => {
      const bare = new Request("http://x/api/bridge/pull", { method: "POST", body: "{}" });
      expect((await B.pull(bare)).status).toBe(401);
      expect((await bridgeCall("settings", { enabled: "yes" })).status).toBe(400);
    });
  });

  describe("sessions", () => {
    it("reconciles the full list, idempotently", async () => {
      expect((await bridgeCall("sessions", { tables: [T12, T13] })).body).toEqual({ ok: true, opened: 2, closed: 0 });
      expect((await bridgeCall("sessions", { tables: [T12, T13] })).body).toEqual({ ok: true, opened: 0, closed: 0 });
      // 13 is checked out
      expect((await bridgeCall("sessions", { tables: [T12] })).body).toEqual({ ok: true, opened: 0, closed: 1 });
      // 12 gets new guests (new order)
      const next = { ...T12, orderId: "33333333-3333-4333-8333-333333333333" };
      expect((await bridgeCall("sessions", { tables: [next] })).body).toEqual({ ok: true, opened: 1, closed: 1 });
      const rows = await db()`select order_id, status from table_sessions where qr_token = ${TOKEN} order by opened_at`;
      expect(rows.filter((r) => r.status === "active").map((r) => r.order_id)).toEqual([next.orderId]);
      // covers and label follow
      await bridgeCall("sessions", { tables: [{ ...next, covers: 5, tableLabel: "12 bis" }] });
      const [s] = await db()`select covers, table_label from table_sessions where order_id = ${next.orderId}`;
      expect(s).toMatchObject({ covers: 5, table_label: "12 bis" });
      expect((await bridgeCall("sessions", { tables: [T12, { ...T13, qrToken: T12.qrToken }] })).status).toBe(400);
    });

    it("a table move keeps the seating (same order on another QR)", async () => {
      await bridgeCall("settings", fixtures.settings);
      await bridgeCall("menu", fixtures.menu);
      await bridgeCall("sessions", { tables: [T12] });
      const p = await phone();
      await bridgeCall("sessions", {
        tables: [{ ...T12, qrToken: T13.qrToken, tableId: T13.tableId, tableLabel: "13" }],
      });
      const s = StateResponse.parse(await body(await G.state(guestRequest("GET", "state", { cookie: p.cookie }))));
      expect(s.session).toMatchObject({ status: "active", tableLabel: "13" });
    });

    it("a regenerated QR (same table, new token) signs out the phones of the old one", async () => {
      await bridgeCall("settings", fixtures.settings);
      await bridgeCall("menu", fixtures.menu);
      await bridgeCall("sessions", { tables: [T12] });
      const p = await phone();
      await bridgeCall("sessions", { tables: [{ ...T12, qrToken: T13.qrToken }] });
      const res = await G.state(guestRequest("GET", "state", { cookie: p.cookie }));
      expect(res.status).toBe(401);
      // the old QR leads nowhere, the new one joins the same seating
      const old = await G.join(guestRequest("POST", "join", { body: { qrToken: TOKEN }, ip: freshIp() }));
      expect(old.status).toBe(404);
      const fresh = await phone(T13.qrToken);
      expect(fresh.sessionId).toBe(p.sessionId);
    });
  });

  describe("bills and menu", () => {
    it("stores a bill only for a known order, and only when the version changed", async () => {
      await bridgeCall("sessions", { tables: [T12] });
      await bridgeCall("bills", { bills: [fixtures.bill, { ...fixtures.bill, orderId: T13.orderId }] });
      const rows = await db()`select version, received_at from bill_snapshots`;
      expect(rows).toHaveLength(1);
      await bridgeCall("bills", { bills: [fixtures.bill] });
      const [again] = await db()`select received_at from bill_snapshots`;
      expect(again!.received_at).toEqual(rows[0]!.received_at);
      await bridgeCall("bills", { bills: [{ ...fixtures.bill, version: "v2" }] });
      expect((await db()`select version from bill_snapshots`)[0]!.version).toBe("v2");
    });

    it("keeps the menu until its version changes", async () => {
      await bridgeCall("menu", fixtures.menu);
      await bridgeCall("menu", { ...fixtures.menu, items: [] }); // same version: ignored
      const [m] = await db()`select data from menu_snapshot`;
      expect(m!.data.items.length).toBe(fixtures.menu.items.length);
    });
  });

  describe("pull and ack", () => {
    async function sendRound() {
      await seed();
      const p = await phone();
      for (const id of [BIRRA, MARGHERITA]) {
        await G.addCartLine(guestRequest("POST", "cart", { cookie: p.cookie, body: { menuItemId: id, quantity: 2 } }));
      }
      await G.sendRound(guestRequest("POST", "rounds", { cookie: p.cookie, body: {} }));
      return p;
    }

    it("hands out pending rounds with ids only, and applies the ack once", async () => {
      const p = await sendRound();
      const pulled = PullResponse.parse((await bridgeCall("pull", {})).body);
      expect(pulled.rounds).toHaveLength(1);
      const round = pulled.rounds[0]!;
      expect(round).toMatchObject({ qrToken: TOKEN, orderId: T12.orderId });
      expect(round.lines.map((l) => [l.menuItemId, l.quantity, l.addedBy]).sort()).toEqual(
        [
          [BIRRA, 2, "Telefono 1"],
          [MARGHERITA, 2, "Telefono 1"],
        ].sort(),
      );
      expect(JSON.stringify(round)).not.toMatch(/price/i);

      const [birra, margherita] = [
        round.lines.find((l) => l.menuItemId === BIRRA)!,
        round.lines.find((l) => l.menuItemId === MARGHERITA)!,
      ];
      const result = {
        roundId: round.roundId,
        status: "accepted",
        printed: true,
        appliedAt: new Date().toISOString(),
        lines: [
          { lineId: birra.lineId, status: "accepted", orderItemId: "77777777-7777-4777-8777-777777777777" },
          { lineId: margherita.lineId, status: "rejected", reason: "unavailable" },
        ],
      };
      expect((await bridgeCall("ack", { rounds: [result], payments: [] })).status).toBe(200);
      // a repeated (even contradicting) ack changes nothing
      await bridgeCall("ack", {
        rounds: [{ ...result, status: "rejected", reason: "table_closed", lines: [] }],
        payments: [],
      });
      const s = StateResponse.parse(await body(await G.state(guestRequest("GET", "state", { cookie: p.cookie }))));
      expect(s.rounds[0]!.status).toBe("accepted");
      const byName = Object.fromEntries(s.rounds[0]!.lines.map((l) => [l.name, l]));
      expect(byName["Birra media"]).toMatchObject({ status: "accepted" });
      expect(byName["Margherita"]).toMatchObject({ status: "rejected", reason: "unavailable" });
      expect(PullResponse.parse((await bridgeCall("pull", {})).body).rounds).toEqual([]);
    });

    it("a whole-round rejection rejects every line", async () => {
      const p = await sendRound();
      const round = PullResponse.parse((await bridgeCall("pull", {})).body).rounds[0]!;
      await bridgeCall("ack", {
        rounds: [
          {
            roundId: round.roundId,
            status: "rejected",
            reason: "table_closed",
            lines: [],
            printed: false,
            appliedAt: new Date().toISOString(),
          },
        ],
        payments: [],
      });
      const s = StateResponse.parse(await body(await G.state(guestRequest("GET", "state", { cookie: p.cookie }))));
      expect(s.rounds[0]).toMatchObject({ status: "rejected", reason: "table_closed" });
      expect(s.rounds[0]!.lines.every((l) => l.status === "rejected" && l.reason === "table_closed")).toBe(true);
    });

    it("rounds of a table closed meanwhile are still handed out (the bridge rejects them)", async () => {
      await sendRound();
      await bridgeCall("sessions", { tables: [] });
      expect(PullResponse.parse((await bridgeCall("pull", {})).body).rounds).toHaveLength(1);
    });

    it("publishes active payment locks, one per order", async () => {
      await seed();
      const p = await phone();
      const bill = (await db()`select data from bill_snapshots`)[0]!.data as { lines: { id: string; paid_by_payment_id: string | null }[] };
      const line = bill.lines.find((l) => l.paid_by_payment_id === null)!;
      const res = await G.startPayment(guestRequest("POST", "payments", { cookie: p.cookie, body: { mode: "items", itemIds: [line.id] } }));
      expect(res.status).toBe(200);
      let pulled = PullResponse.parse((await bridgeCall("pull", {})).body);
      expect(pulled.locks).toEqual([
        expect.objectContaining({ orderId: ORDER, itemIds: [line.id], wholeBill: false }),
      ]);
      // an expired lock is not published
      await db()`update payments set locked_until = now() - interval '1 second'`;
      pulled = PullResponse.parse((await bridgeCall("pull", {})).body);
      expect(pulled.locks).toEqual([]);
    });

    it("an unknown round or payment in an ack is ignored", async () => {
      const res = await bridgeCall("ack", {
        rounds: [
          {
            roundId: "88888888-8888-4888-8888-888888888888",
            status: "accepted",
            lines: [],
            printed: true,
            appliedAt: new Date().toISOString(),
          },
        ],
        payments: [{ paymentId: "99999999-9999-4999-8999-999999999999", status: "recorded" }],
      });
      expect(res.status).toBe(200);
    });
  });
});
