import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { JoinResponse, StateResponse, CartLineView, RoundView, MAX_DEVICES_PER_SESSION } from "@rms/qr-contracts";
import { encodeCookieValue } from "../cookie";
import { db } from "../db";
import {
  body,
  bridgeCall,
  closeDb,
  cookieFrom,
  fixtures,
  freshIp,
  guestRequest,
  resetDb,
  seed,
  setupTestDb,
  TOKEN,
  type Phone,
} from "../test/helpers";
import * as G from "./handlers";

const available = setupTestDb("guest");

const MARGHERITA = "480da9ef-c710-59fd-bf74-dd63464c2dbf";
const BOSCAIOLA = "2c903730-c579-5c57-befc-9040ad5d9fe1"; // available=false
const BIRRA = "bf02cf88-e4a8-57e4-8235-bd7e1f35e624"; // allowsVariations=false
const BUFALA = "15590967-ec9c-5433-86ef-d0fb1ad47518"; // pantry, 2.00
const BASILICO = "a9731284-4e3f-5d37-940c-d84aeae33911"; // in the Margherita
const NOT_IN_PANTRY = "2f7b97e6-0000-0000-0000-000000000000";
const BEN_COTTA = "c96dfd42-ca6e-5966-9cb5-70bdaf3b73ef";
const OTHER_TOKEN = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";

async function join(token = TOKEN, extra: { deviceName?: string; cookie?: string; ip?: string } = {}) {
  return G.join(
    guestRequest("POST", "join", {
      body: { qrToken: token, ...(extra.deviceName ? { deviceName: extra.deviceName } : {}) },
      cookie: extra.cookie,
      ip: extra.ip ?? freshIp(),
    }),
  );
}

async function phone(token = TOKEN, deviceName?: string): Promise<Phone> {
  const res = await join(token, { deviceName });
  expect(res.status).toBe(200);
  const b = JoinResponse.parse(await body(res));
  return { cookie: cookieFrom(res), deviceId: b.deviceId, sessionId: b.sessionId, label: b.deviceLabel };
}

const add = (p: Phone, line: Record<string, unknown>) =>
  G.addCartLine(guestRequest("POST", "cart", { cookie: p.cookie, body: { quantity: 1, ...line } }));
const getState = async (p: Phone, headers: Record<string, string> = {}) =>
  G.state(guestRequest("GET", "state", { cookie: p.cookie, headers }));
const errCode = async (res: Response) => (await body(res))?.error?.code;

describe.skipIf(!available)("guest API", () => {
  beforeEach(async () => {
    await resetDb();
    await seed();
  });
  afterAll(closeDb);

  describe("join", () => {
    it("sets a signed httpOnly cookie and numbers the phones", async () => {
      const res = await join();
      expect(res.status).toBe(200);
      const set = res.headers.get("set-cookie")!;
      expect(set).toMatch(/^tavola_s=/);
      expect(set).toMatch(/HttpOnly/);
      expect(set).toMatch(/SameSite=Lax/);
      const a = JoinResponse.parse(await body(res));
      expect(a.deviceLabel).toBe("Telefono 1");
      expect(a.tableLabel).toBe("12");
      expect((await phone()).label).toBe("Telefono 2");
      expect((await phone(TOKEN, "Giulia")).label).toBe("Giulia");
    });

    it("gives a returning phone its own device back", async () => {
      const p = await phone();
      const again = JoinResponse.parse(await body(await join(TOKEN, { cookie: p.cookie })));
      expect(again.deviceId).toBe(p.deviceId);
    });

    it("refuses closed, unknown and disabled", async () => {
      expect(await errCode(await join(OTHER_TOKEN))).toBe("not_found");
      await bridgeCall("sessions", { tables: [] });
      expect(await errCode(await join())).toBe("session_closed");
      await bridgeCall("sessions", fixtures.openTables);
      await bridgeCall("settings", { ...fixtures.settings, enabled: false });
      expect(await errCode(await join())).toBe("module_disabled");
    });

    it("caps the phones per table", async () => {
      for (let i = 0; i < MAX_DEVICES_PER_SESSION; i++) await phone();
      expect(await errCode(await join())).toBe("too_many_devices");
    });

    it("rate-limits joins per IP", async () => {
      let last: Response | undefined;
      for (let i = 0; i < 31; i++) last = await join(TOKEN, { ip: "192.0.2.7" });
      expect(last!.status).toBe(429);
      expect(await errCode(last!)).toBe("rate_limited");
    });

    it("rejects a malformed token", async () => {
      expect(await errCode(await join("12"))).toBe("invalid");
    });
  });

  describe("cookie", () => {
    it("rejects no cookie and a forged one", async () => {
      expect(await errCode(await G.state(guestRequest("GET", "state")))).toBe("unauthorized");
      const p = await phone();
      const [name, value] = p.cookie.split("=") as [string, string];
      const forged = value.slice(0, -2) + (value.endsWith("AA") ? "BB" : "AA");
      expect(await errCode(await getState({ ...p, cookie: `${name}=${forged}` }))).toBe("unauthorized");
      // swapping the device id keeps the old signature → invalid
      const parts = value.split(".");
      const swapped = `${parts[0]}.${"00000000-0000-4000-8000-000000000000"}.${parts[2]}`;
      expect(await errCode(await getState({ ...p, cookie: `${name}=${swapped}` }))).toBe("unauthorized");
    });

    it("a correctly signed cookie mixing two tables is refused", async () => {
      await bridgeCall("sessions", {
        tables: [
          ...fixtures.openTables.tables,
          { ...fixtures.openTables.tables[0], qrToken: OTHER_TOKEN, tableLabel: "13",
            tableId: "11111111-1111-4111-8111-111111111111", orderId: "22222222-2222-4222-8222-222222222222" },
        ],
      });
      const a = await phone(TOKEN);
      const b = await phone(OTHER_TOKEN);
      // session of table 12 + device of table 13, validly signed
      const mixed = `tavola_s=${encodeCookieValue({ sessionId: a.sessionId, deviceId: b.deviceId })}`;
      expect(await errCode(await getState({ ...a, cookie: mixed }))).toBe("unauthorized");

      // table 13 cannot touch table 12's cart
      const line = CartLineView.parse(await body(await add(a, { menuItemId: BIRRA })));
      const r = await G.updateCartLine(
        guestRequest("PATCH", `cart/${line.lineId}`, { cookie: b.cookie, body: { quantity: 5 } }),
        line.lineId,
      );
      expect(await errCode(r)).toBe("not_found");
      // joining table 13 with table 12's cookie makes a new phone at 13
      const moved = JoinResponse.parse(await body(await join(OTHER_TOKEN, { cookie: a.cookie })));
      expect(moved.sessionId).toBe(b.sessionId);
      expect(moved.deviceId).not.toBe(a.deviceId);
    });
  });

  describe("state", () => {
    it("answers 304 when nothing changed and 200 after a change", async () => {
      const p = await phone();
      const s1 = StateResponse.parse(await body(await getState(p)));
      expect(s1.bill?.version).toBe("bill-fixture-1");
      expect(s1.menuVersion).toBe("menu-fixture-1");
      expect(s1.restaurantOnline).toBe(true);
      expect((await getState(p, { "if-none-match": s1.etag })).status).toBe(304);
      await add(p, { menuItemId: BIRRA });
      const r = await getState(p, { "if-none-match": s1.etag });
      expect(r.status).toBe(200);
      expect(StateResponse.parse(await body(r)).cart).toHaveLength(1);
    });

    it("shows a closed table as closed, with nothing of it", async () => {
      const p = await phone();
      await add(p, { menuItemId: BIRRA });
      await bridgeCall("sessions", { tables: [] });
      const s = StateResponse.parse(await body(await getState(p)));
      expect(s.session.status).toBe("closed");
      expect(s.cart).toEqual([]);
      expect(s.bill).toBeNull();
      expect(await errCode(await add(p, { menuItemId: BIRRA }))).toBe("session_closed");
      expect(await errCode(await G.sendRound(guestRequest("POST", "rounds", { cookie: p.cookie, body: {} })))).toBe(
        "session_closed",
      );
    });

    it("a new seating at the same table never sees the old one", async () => {
      const old = await phone();
      await add(old, { menuItemId: BIRRA });
      await bridgeCall("sessions", {
        tables: [{ ...fixtures.openTables.tables[0], orderId: "33333333-3333-4333-8333-333333333333" }],
      });
      const fresh = await phone();
      expect(fresh.sessionId).not.toBe(old.sessionId);
      const s = StateResponse.parse(await body(await getState(fresh)));
      expect(s.cart).toEqual([]);
      expect(s.bill).toBeNull();
      expect(StateResponse.parse(await body(await getState(old))).session.status).toBe("closed");
    });

    it("module switched off → module_disabled everywhere", async () => {
      const p = await phone();
      await bridgeCall("settings", { ...fixtures.settings, enabled: false });
      expect(await errCode(await getState(p))).toBe("module_disabled");
      expect(await errCode(await add(p, { menuItemId: BIRRA }))).toBe("module_disabled");
      expect(await errCode(await G.menu(guestRequest("GET", "menu", { cookie: p.cookie })))).toBe("module_disabled");
      expect(await errCode(await G.sendRound(guestRequest("POST", "rounds", { cookie: p.cookie, body: {} })))).toBe(
        "module_disabled",
      );
    });
  });

  describe("menu", () => {
    it("hides variations when they are off", async () => {
      const p = await phone();
      const full = await body(await G.menu(guestRequest("GET", "menu", { cookie: p.cookie })));
      expect(full.pantry.length).toBeGreaterThan(0);
      await bridgeCall("settings", { ...fixtures.settings, allowVariations: false });
      const res = await G.menu(guestRequest("GET", "menu", { cookie: p.cookie }));
      const m = await body(res);
      expect(m.pantry).toEqual([]);
      expect(m.notes).toEqual([]);
      expect(m.items.every((i: { allowsVariations: boolean }) => !i.allowsVariations)).toBe(true);
      const etag = res.headers.get("etag")!;
      expect(
        (await G.menu(guestRequest("GET", "menu", { cookie: p.cookie, headers: { "if-none-match": etag } }))).status,
      ).toBe(304);
    });
  });

  describe("cart", () => {
    it("previews the price with the POS rules and ignores any price sent", async () => {
      const p = await phone();
      const res = await add(p, {
        menuItemId: MARGHERITA,
        addedIngredientIds: [BUFALA],
        removedIngredientIds: [BASILICO],
        noteIds: [BEN_COTTA],
        unitPrice: 0.01,
        price: 0,
      });
      expect(res.status).toBe(200);
      const line = CartLineView.parse(await body(res));
      expect(line.unitPrice).toBe(10); // 8.00 + bufala 2.00 (basilico credits 0)
      expect(line.added).toEqual([{ id: BUFALA, name: "mozzarella di bufala" }]);
      expect(line.removed[0]!.name).toBe("basilico");
      expect(line.notes).toEqual([{ id: BEN_COTTA, text: "Ben cotta" }]);
      expect(line.mine).toBe(true);
    });

    it("merges the same line from the same phone, not from another", async () => {
      const a = await phone();
      const b = await phone();
      const l1 = CartLineView.parse(await body(await add(a, { menuItemId: BIRRA, quantity: 2 })));
      const l2 = CartLineView.parse(await body(await add(a, { menuItemId: BIRRA, quantity: 3 })));
      expect(l2.lineId).toBe(l1.lineId);
      expect(l2.quantity).toBe(5);
      const l3 = CartLineView.parse(await body(await add(b, { menuItemId: BIRRA })));
      expect(l3.lineId).not.toBe(l1.lineId);
      const l4 = CartLineView.parse(await body(await add(a, { menuItemId: MARGHERITA, noteIds: [BEN_COTTA] })));
      const l5 = CartLineView.parse(await body(await add(a, { menuItemId: MARGHERITA })));
      expect(l5.lineId).not.toBe(l4.lineId);
      expect(await errCode(await add(a, { menuItemId: BIRRA, quantity: 16 }))).toBe("invalid");
    });

    it("validates against the menu", async () => {
      const p = await phone();
      expect(await errCode(await add(p, { menuItemId: "99999999-9999-4999-8999-999999999999" }))).toBe("not_found");
      expect(await errCode(await add(p, { menuItemId: BOSCAIOLA }))).toBe("invalid");
      // removing something not in the dish
      expect(await errCode(await add(p, { menuItemId: MARGHERITA, removedIngredientIds: [BUFALA] }))).toBe("invalid");
      // adding something already in the dish
      expect(await errCode(await add(p, { menuItemId: MARGHERITA, addedIngredientIds: [BASILICO] }))).toBe("invalid");
      // adding something not in the pantry
      expect(await errCode(await add(p, { menuItemId: MARGHERITA, addedIngredientIds: [NOT_IN_PANTRY] }))).toBe("invalid");
      expect(
        await errCode(await add(p, { menuItemId: MARGHERITA, noteIds: ["44444444-4444-4444-8444-444444444444"] })),
      ).toBe("invalid");
      expect(await errCode(await add(p, { menuItemId: BIRRA, noteIds: [BEN_COTTA] }))).toBe("variations_disabled");
      expect(await errCode(await add(p, { menuItemId: BIRRA, quantity: 21 }))).toBe("invalid");
      expect(await errCode(await add(p, { menuItemId: BIRRA, quantity: 0 }))).toBe("invalid");
    });

    it("never accepts a coperto, even if one reached the menu", async () => {
      const coperto = "55555555-5555-4555-8555-555555555555";
      await bridgeCall("menu", {
        ...fixtures.menu,
        version: "menu-with-coperto",
        items: [
          ...fixtures.menu.items,
          { ...fixtures.menu.items[0], id: coperto, name: "Coperto", ingredients: [], allowsVariations: false },
        ],
      });
      const p = await phone();
      expect(await errCode(await add(p, { menuItemId: coperto }))).toBe("not_found");
    });

    it("refuses variations when the switch is off", async () => {
      await bridgeCall("settings", { ...fixtures.settings, allowVariations: false });
      const p = await phone();
      expect(await errCode(await add(p, { menuItemId: MARGHERITA, addedIngredientIds: [BUFALA] }))).toBe(
        "variations_disabled",
      );
      expect(await errCode(await add(p, { menuItemId: MARGHERITA, noteIds: [BEN_COTTA] }))).toBe(
        "variations_disabled",
      );
      expect((await add(p, { menuItemId: MARGHERITA })).status).toBe(200);
    });

    it("any phone of the table changes or removes any line", async () => {
      const a = await phone();
      const b = await phone();
      const line = CartLineView.parse(await body(await add(a, { menuItemId: BIRRA })));
      const patched = await G.updateCartLine(
        guestRequest("PATCH", `cart/${line.lineId}`, { cookie: b.cookie, body: { quantity: 4 } }),
        line.lineId,
      );
      const v = CartLineView.parse(await body(patched));
      expect(v.quantity).toBe(4);
      expect(v.mine).toBe(false);
      expect(v.addedBy.deviceId).toBe(a.deviceId);
      const zero = await G.updateCartLine(
        guestRequest("PATCH", `cart/${line.lineId}`, { cookie: b.cookie, body: { quantity: 0 } }),
        line.lineId,
      );
      expect(zero.status).toBe(204);
      const l2 = CartLineView.parse(await body(await add(a, { menuItemId: BIRRA })));
      expect((await G.deleteCartLine(guestRequest("DELETE", `cart/${l2.lineId}`, { cookie: b.cookie }), l2.lineId)).status).toBe(204);
      expect(await errCode(await G.deleteCartLine(guestRequest("DELETE", "cart/x", { cookie: b.cookie }), "x"))).toBe(
        "not_found",
      );
    });
  });

  describe("rounds", () => {
    const send = (p: Phone) => G.sendRound(guestRequest("POST", "rounds", { cookie: p.cookie, body: {} }));

    it("turns the whole cart into one pending round and empties it", async () => {
      const a = await phone();
      const b = await phone(TOKEN, "Giulia");
      await add(a, { menuItemId: MARGHERITA, addedIngredientIds: [BUFALA] });
      await add(b, { menuItemId: BIRRA, quantity: 2 });
      const res = await send(b);
      expect(res.status).toBe(200);
      const round = RoundView.parse(await body(res));
      expect(round.status).toBe("pending");
      expect(round.lines.map((l) => [l.name, l.quantity]).sort()).toEqual([
        ["Birra media", 2],
        ["Margherita", 1],
      ]);
      const s = StateResponse.parse(await body(await getState(a)));
      expect(s.cart).toEqual([]);
      expect(s.rounds).toHaveLength(1);
      const [line] = await db()`select added_by, added_ingredient_ids from round_lines where name = 'Margherita'`;
      expect(line!.added_by).toBe("Telefono 1");
      expect(line!.added_ingredient_ids).toEqual([BUFALA]);
    });

    it("refuses an empty cart and more than 3 rounds a minute", async () => {
      const p = await phone();
      expect(await errCode(await send(p))).toBe("invalid");
      for (let i = 0; i < 3; i++) {
        await add(p, { menuItemId: BIRRA });
        expect((await send(p)).status).toBe(200);
      }
      await add(p, { menuItemId: BIRRA });
      expect(await errCode(await send(p))).toBe("rate_limited");
      // the cart is kept for later
      expect(StateResponse.parse(await body(await getState(p))).cart).toHaveLength(1);
    });
  });
});
