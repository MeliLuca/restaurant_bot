import { beforeEach, describe, expect, it } from "vitest";
import { lineToDecrement, linesFor, unsentKeys, useTicketStore, type SelectedModifier } from "./ticket-store";
import { buildCustomSpec } from "@/lib/custom-dish/spec";
import { proposal } from "@/lib/custom-dish/proposal-fixture";

const initial = useTicketStore.getState();
const base = { id: "m-bc", name: "Burrata e crudo", price: 9 };
const pist: SelectedModifier = {
  ingredientId: "pist", name: "Pistacchio", priceAdjustment: 1.5, isRemoval: false,
};

describe("ticket merging with su misura lines", () => {
  beforeEach(() => useTicketStore.setState(initial, true));

  it("a later tap never bumps a su misura line", () => {
    const s = useTicketStore.getState();
    s.addLines([{
      menuItemId: base.id, name: base.name, unitPrice: base.price, quantity: 1,
      modifiers: [pist], customSpec: buildCustomSpec(proposal(), "variation", "search"),
    }]);
    useTicketStore.getState().addItem(base, [pist]);
    const lines = useTicketStore.getState().lines;
    expect(lines).toHaveLength(2);
    expect(lines.find((l) => l.customSpec)?.quantity).toBe(1);
  });

  it("plain taps of the same dish still merge", () => {
    useTicketStore.getState().addItem(base);
    useTicketStore.getState().addItem(base);
    const lines = useTicketStore.getState().lines;
    expect(lines).toHaveLength(1);
    expect(lines[0].quantity).toBe(2);
  });
});

describe("composeVariation", () => {
  beforeEach(() => useTicketStore.setState(initial, true));

  const diavola = { id: "m-dia", name: "Diavola", price: 8 };
  const margherita = { id: "m-mar", name: "Margherita", price: 6 };
  const noFunghi: SelectedModifier = {
    ingredientId: "fun", name: "Funghi", priceAdjustment: 0, isRemoval: true,
  };
  const s = () => useTicketStore.getState();
  const tap = (item: typeof diavola, n: number) => {
    for (let i = 0; i < n; i++) s().addItem(item);
  };
  const total = () => s().lines.reduce((a, l) => a + l.quantity, 0);
  const vary = (n: number, change: Partial<{ modifiers: SelectedModifier[]; notes: string[]; basePrice: number | null }> = {}) =>
    s().composeVariation(diavola, n, {
      modifiers: [noFunghi], notes: [], basePrice: null, ...change,
    });

  it("varies 2 of 3 plain pieces", () => {
    tap(diavola, 3);
    vary(2);
    const lines = s().lines;
    expect(lines).toHaveLength(2);
    expect(lines[0].modifiers).toEqual([]);
    expect(lines[0].quantity).toBe(1);
    expect(lines[1].modifiers).toEqual([noFunghi]);
    expect(lines[1].quantity).toBe(2);
    expect(total()).toBe(3);
  });

  it("varies all 3: plain line disappears, varied takes its place", () => {
    tap(margherita, 1);
    tap(diavola, 3);
    s().addLines([{ menuItemId: "m-x", name: "X", unitPrice: 1, quantity: 1, modifiers: [] }]);
    vary(3);
    const lines = s().lines;
    expect(lines.map((l) => l.menuItemId)).toEqual(["m-mar", "m-dia", "m-x"]);
    expect(lines[1].modifiers).toEqual([noFunghi]);
    expect(lines[1].quantity).toBe(3);
  });

  it("merges into an identical varied line", () => {
    tap(diavola, 3);
    s().addLines([{ menuItemId: diavola.id, name: "Diavola", unitPrice: 8, quantity: 1, modifiers: [noFunghi] }]);
    vary(2);
    const lines = s().lines;
    expect(lines).toHaveLength(2);
    expect(lines.find((l) => l.modifiers.length === 0)?.quantity).toBe(1);
    expect(lines.find((l) => l.modifiers.length === 1)?.quantity).toBe(3);
  });

  it("notes compare order-insensitively", () => {
    tap(diavola, 2);
    s().addLines([{ menuItemId: diavola.id, name: "Diavola", unitPrice: 8, quantity: 1, modifiers: [], notes: ["Prima", "Ben cotta"] }]);
    vary(2, { modifiers: [], notes: ["Ben cotta", "Prima"] });
    const lines = s().lines;
    expect(lines).toHaveLength(1);
    expect(lines[0].quantity).toBe(3);
  });

  it("nothing changed with plain pieces is a no-op", () => {
    tap(diavola, 2);
    const before = s().lines;
    vary(2, { modifiers: [] });
    expect(s().lines).toEqual(before);
  });

  it("nothing changed without plain pieces adds count plain", () => {
    vary(2, { modifiers: [] });
    const lines = s().lines;
    expect(lines).toHaveLength(1);
    expect(lines[0].modifiers).toEqual([]);
    expect(lines[0].quantity).toBe(2);
  });

  it("no plain pieces: adds a varied line of count", () => {
    vary(2);
    const lines = s().lines;
    expect(lines).toHaveLength(1);
    expect(lines[0].modifiers).toEqual([noFunghi]);
    expect(lines[0].quantity).toBe(2);
  });

  it("price override never merges with list price", () => {
    s().addLines([{ menuItemId: diavola.id, name: "Diavola", unitPrice: 8, quantity: 1, modifiers: [noFunghi] }]);
    vary(1, { basePrice: 6 });
    const lines = s().lines;
    expect(lines).toHaveLength(2);
    expect(lines[1].priceOverridden).toBe(true);
    expect(lines[1].unitPrice).toBe(6);
  });

  it("count above N is capped at N", () => {
    tap(diavola, 2);
    vary(5);
    const lines = s().lines;
    expect(lines).toHaveLength(1);
    expect(lines[0].modifiers).toEqual([noFunghi]);
    expect(lines[0].quantity).toBe(2);
  });
});

describe("lineToDecrement", () => {
  beforeEach(() => useTicketStore.setState(initial, true));
  const diavola = { id: "m-dia", name: "Diavola", price: 8 };

  it("a − after a price-only conversion takes from the plain line", () => {
    const s = () => useTicketStore.getState();
    s().addItem(diavola); s().addItem(diavola); s().addItem(diavola);
    s().composeVariation(diavola, 1, { modifiers: [], notes: [], basePrice: 6 });
    const line = lineToDecrement(s().lines, diavola.id);
    expect(line?.priceOverridden).toBeFalsy();
    expect(line?.quantity).toBe(2);
  });

  it("falls back to the most recent line of the dish", () => {
    const s = () => useTicketStore.getState();
    s().addItem(diavola);
    s().composeVariation(diavola, 1, { modifiers: [], notes: ["Prima"], basePrice: null });
    expect(lineToDecrement(s().lines, diavola.id)?.notes).toEqual(["Prima"]);
  });
});

describe("ordine in pausa: stash per target", () => {
  beforeEach(() => useTicketStore.setState(initial, true));
  const s = () => useTicketStore.getState();
  const dish = { id: "m-x", name: "Margherita", price: 6 };

  function twoTables() {
    s().setTable("A", "T1");
    s().addItem(dish);
    s().setDraftCovers(2);
    s().setTable("B", "T2");
    s().addItem(dish);
  }

  it("unsentKeys include il target corrente e gli stash", () => {
    twoTables();
    expect(unsentKeys(s()).sort()).toEqual(["t:A:", "t:B:"]);
  });

  it("il target corrente svuotato non conta, anche se ha ancora uno stash", () => {
    twoTables();
    s().setTable("A", "T1");
    s().removeItem(s().lines[0].lineId);
    expect(unsentKeys(s())).toEqual(["t:B:"]);
    expect(linesFor(s(), "t:A:").lines).toEqual([]);
  });

  it("dropTarget svuota tutto e tornando al tavolo non riappare nulla", () => {
    twoTables();
    s().setClaim("t:A:", "row-1");
    s().setTable("A", "T1");
    s().dropTarget("t:A:");
    expect(s().lines).toEqual([]);
    s().setTable("B", "T2");
    s().setTable("A", "T1");
    expect(s().lines).toEqual([]);
    expect(s().draftCovers["t:A:"]).toBeUndefined();
    expect(s().claims["t:A:"]).toBeUndefined();
  });

  it("dropTarget su un target non corrente non tocca quello corrente", () => {
    twoTables();
    s().dropTarget("t:A:");
    expect(s().lines).toHaveLength(1);
    expect(unsentKeys(s())).toEqual(["t:B:"]);
  });

  it("restoreTarget rigenera i lineId e precede le righe locali", () => {
    s().setTable("A", "T1");
    s().addItem(dish);
    const local = s().lines[0];
    const parked = [{ ...local, lineId: "old", quantity: 3 }];
    s().restoreTarget("t:A:", parked, 3);
    expect(s().lines.map((l) => l.quantity)).toEqual([3, 1]);
    expect(s().lines[0].lineId).not.toBe("old");
    expect(s().draftCovers["t:A:"]).toBe(3);
  });

  it("restoreTarget su un altro target finisce nel suo stash", () => {
    s().setTable("B", "T2");
    s().restoreTarget("t:A:", [{ lineId: "x", menuItemId: "m-x", name: "n", unitPrice: 6, quantity: 2, modifiers: [] }], null);
    expect(s().lines).toEqual([]);
    s().setTable("A", "T1");
    expect(s().lines).toHaveLength(1);
  });
});

describe("ordine in pausa: correzioni", () => {
  beforeEach(() => useTicketStore.setState(initial, true));
  const s = () => useTicketStore.getState();
  const coperto = { id: "m-cop", name: "Coperto", price: 1.5 };

  it("setClaim con lo stesso valore non cambia lo stato", () => {
    s().setClaim("t:A:", "p1");
    const before = s().claims;
    s().setClaim("t:A:", "p1");
    expect(s().claims).toBe(before);
  });

  it("riprendere non raddoppia il coperto", () => {
    s().setTable("A", "T1");
    s().setCopertoLine(coperto, 2);
    const parked = s().lines;
    s().restoreTarget("t:A:", parked, 2);
    expect(s().lines.map((l) => l.quantity)).toEqual([2]);
  });

  it("dropTargets toglie tutti i sottoconti di un tavolo", () => {
    s().setTable("A", "T1");
    s().addItem(coperto);
    s().setSubtable("x");
    s().addItem(coperto);
    s().setTable("B", "T2");
    s().addItem(coperto);
    s().dropTargets("t:A:");
    expect(unsentKeys(s())).toEqual(["t:B:"]);
  });
});
