import { describe, expect, it } from "vitest";
import {
  keyOfParked,
  lostClaims,
  parkedTotal,
  routeTarget,
  shouldResume,
  targetsToPark,
  type ParkedOrder,
} from "./rules";

export const row = (over: Partial<ParkedOrder> = {}): ParkedOrder => ({
  id: "p1", table_id: "A", subtable: null, order_id: null, lines: [],
  covers: null, parked_by: null, parked_name: "Anna", parked_at: "",
  updated_at: "", claimed_by: null, claimed_name: null, seated_by_park: false,
  ...over,
});

describe("routeTarget", () => {
  it("legge tavolo, sottoconto e asporto", () => {
    expect(routeTarget("/m/t/A/order", "")).toBe("t:A:");
    expect(routeTarget("/m/t/A/order", "?s=Gino")).toBe("t:A:Gino");
    expect(routeTarget("/m/ta/o1/order", "")).toBe("ta:o1");
    expect(routeTarget("/m/o/x", "")).toBeNull();
    expect(routeTarget("/pos", "")).toBeNull();
  });
});

describe("targetsToPark", () => {
  const both = ["t:A:", "t:B:"];
  it("in cassa risparmia solo il target corrente", () => {
    expect(targetsToPark(both, "t:A:", "/pos", "")).toEqual(["t:B:"]);
  });
  it("fuori da una pagina d'ordine mette in pausa tutto", () => {
    expect(targetsToPark(both, "t:A:", "/m/t/A", "")).toEqual(both);
  });
  it("sul telefono il corrente resta solo se l'URL è il suo", () => {
    expect(targetsToPark(both, "t:A:", "/m/t/A/order", "")).toEqual(["t:B:"]);
    expect(targetsToPark(both, "t:A:", "/m/t/B/order", "")).toEqual(both);
  });
});

describe("keyOfParked", () => {
  it("tavolo e asporto", () => {
    expect(keyOfParked(row())).toBe("t:A:");
    expect(keyOfParked(row({ subtable: "Gino" }))).toBe("t:A:Gino");
    expect(keyOfParked(row({ table_id: null, order_id: "o1" }))).toBe("ta:o1");
  });
});

describe("lostClaims", () => {
  const claims = { "t:A:": "p1" };
  const writes = { "t:A:": 100 };
  const lost = (rows: ParkedOrder[], fetchedAt: number) =>
    lostClaims(claims, rows, "me", fetchedAt, writes);

  it("un altro dispositivo: persa, anche con un fetch vecchio", () => {
    expect(lost([row({ claimed_by: "you" })], 50)).toEqual(["t:A:"]);
  });
  it("assente o senza titolare: persa solo se il fetch è successivo alla scrittura", () => {
    expect(lost([], 50)).toEqual([]);
    expect(lost([row()], 50)).toEqual([]);
    expect(lost([], 150)).toEqual(["t:A:"]);
    expect(lost([row()], 150)).toEqual(["t:A:"]);
  });
  it("mia: non persa", () => {
    expect(lost([row({ claimed_by: "me" })], 150)).toEqual([]);
  });
});

describe("shouldResume", () => {
  const base = { device: "me", hasLocalLines: false, arrivedOnPhoneOrder: false };
  it("arrivo sul telefono, riga libera", () => {
    expect(shouldResume({ ...base, row: row(), arrivedOnPhoneOrder: true })).toBe(true);
  });
  it("righe locali su riga mia", () => {
    expect(shouldResume({ ...base, row: row({ claimed_by: "me" }), hasLocalLines: true })).toBe(true);
  });
  it("mai la riga di un altro", () => {
    expect(shouldResume({ ...base, row: row({ claimed_by: "you" }), hasLocalLines: true, arrivedOnPhoneOrder: true })).toBe(false);
  });
  it("senza arrivo e senza righe (consultazione) non riprende", () => {
    expect(shouldResume({ ...base, row: row() })).toBe(false);
    expect(shouldResume({ ...base, row: null, arrivedOnPhoneOrder: true })).toBe(false);
  });
});

describe("parkedTotal", () => {
  it("2 × (8 + 1,5)", () => {
    const p = row({ lines: [{ lineId: "l", menuItemId: "m", name: "n", unitPrice: 8, quantity: 2,
      modifiers: [{ ingredientId: "i", name: "x", priceAdjustment: 1.5, isRemoval: false }] }] });
    expect(parkedTotal(p)).toBe(19);
  });
});
