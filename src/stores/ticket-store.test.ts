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
    useTicketStore.getState().addItem(base, { modifiers: [pist], notes: [], basePrice: null });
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

describe("equal lines are one line", () => {
  beforeEach(() => useTicketStore.setState(initial, true));

  const margherita = { id: "m-mar", name: "Margherita", price: 6 };
  const diavola = { id: "m-dia", name: "Diavola", price: 8 };
  const noMozzarella: SelectedModifier = {
    ingredientId: "moz", name: "Mozzarella", priceAdjustment: 0, isRemoval: true,
  };
  const extraMozzarella: SelectedModifier = {
    ingredientId: "moz", name: "Mozzarella", priceAdjustment: 1, isRemoval: false,
  };
  const s = () => useTicketStore.getState();
  const quantities = () => s().lines.map((l) => l.quantity);
  const varied = (modifiers: SelectedModifier[], notes: string[] = [], basePrice: number | null = null) =>
    ({ modifiers, notes, basePrice });

  it("a varied piece joins an identical one, in any order of choices", () => {
    s().addItem(margherita, varied([noMozzarella, pist], ["Prima", "Ben cotta"]));
    s().addItem(margherita, varied([pist, noMozzarella], ["Ben cotta", "Prima"]));
    expect(quantities()).toEqual([2]);
  });

  it.each([
    ["a removal", varied([noMozzarella])],
    ["an addition of the same ingredient", varied([extraMozzarella])],
    ["a note", varied([], ["Ben cotta"])],
    ["a hand price", varied([], [], 5)],
  ])("%s keeps the piece apart from the plain one", (_, change) => {
    s().addItem(margherita);
    s().addItem(margherita, change);
    s().addItem(margherita);
    expect(quantities()).toEqual([2, 1]);
  });

  it("adding and removing the same ingredient never join", () => {
    s().addItem(margherita, varied([noMozzarella]));
    s().addItem(margherita, varied([extraMozzarella]));
    expect(quantities()).toEqual([1, 1]);
  });

  it("editLine changes the whole row", () => {
    s().addItem(margherita);
    s().setQuantity(s().lines[0].lineId, 3);
    s().editLine(s().lines[0].lineId, varied([noMozzarella]));
    expect(quantities()).toEqual([3]);
    expect(s().lines[0].modifiers).toEqual([noMozzarella]);
    expect(s().lines[0].priceOverridden).toBeFalsy();
  });

  it("an edit that makes two rows equal joins them", () => {
    s().addItem(margherita);
    s().addItem(diavola);
    s().addItem(margherita, varied([noMozzarella]));
    s().editLine(s().lines[2].lineId, varied([]));
    expect(s().lines.map((l) => [l.menuItemId, l.quantity])).toEqual([["m-mar", 2], ["m-dia", 1]]);
  });

  it("variations and price of one edit land together, on that row only", () => {
    s().addItem(margherita);
    s().addItem(margherita);
    s().addItem(margherita, varied([noMozzarella]));
    s().editLine(s().lines[1].lineId, varied([], [], 5));
    expect(s().lines.map((l) => [l.quantity, l.unitPrice])).toEqual([[2, 6], [1, 5]]);
    expect(s().lines[1].priceOverridden).toBe(true);
  });

  it("setLinePrices prices every row before joining equal ones", () => {
    s().addItem(margherita, varied([], [], 8));
    s().addItem(margherita);
    const [a, b] = s().lines;
    s().setLinePrices({ [a.lineId]: 6, [b.lineId]: 4.5 });
    expect(s().lines.map((l) => [l.quantity, l.unitPrice])).toEqual([[1, 6], [1, 4.5]]);
    s().setLinePrices({ [a.lineId]: 5, [b.lineId]: 5 });
    expect(s().lines.map((l) => [l.quantity, l.unitPrice])).toEqual([[2, 5]]);
  });

  it("the same su misura dish added twice is one row", () => {
    const line = {
      menuItemId: base.id, name: base.name, unitPrice: base.price, quantity: 1,
      modifiers: [pist], customSpec: buildCustomSpec(proposal(), "variation", "search"),
    };
    s().addLines([line]);
    s().addLines([line]);
    expect(quantities()).toEqual([2]);
  });

  it("two off-menu dishes on the same placeholder stay apart", () => {
    const line = { menuItemId: "ph", unitPrice: 9, quantity: 1, modifiers: [] };
    s().addLines([
      { ...line, name: "Pizza X", customName: "Pizza X" },
      { ...line, name: "Pizza Y", customName: "Pizza Y" },
    ]);
    expect(quantities()).toEqual([1, 1]);
  });
});

describe("lineToDecrement", () => {
  beforeEach(() => useTicketStore.setState(initial, true));
  const diavola = { id: "m-dia", name: "Diavola", price: 8 };
  const s = () => useTicketStore.getState();

  it("a − after a hand-priced piece takes from a plain piece", () => {
    s().addItem(diavola);
    s().addItem(diavola, { modifiers: [], notes: ["Prima"], basePrice: null });
    s().setLinePrices({ [s().lines[1].lineId]: 6 });
    const line = lineToDecrement(s().lines, diavola.id);
    expect(line?.priceOverridden).toBeFalsy();
    expect(line?.lineId).toBe(s().lines[0].lineId);
  });

  it("falls back to the most recent line of the dish", () => {
    s().addItem(diavola);
    s().editLine(s().lines[0].lineId, { modifiers: [], notes: ["Prima"], basePrice: null });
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

  it("restoreTarget rigenera i lineId e unisce le righe uguali a quelle locali", () => {
    s().setTable("A", "T1");
    s().addItem(dish);
    const local = s().lines[0];
    const other = { ...local, menuItemId: "m-y" };
    // saved by a phone that still kept one row per piece
    const parked = [other, { ...local, lineId: "old" }, { ...local, lineId: "old2" }];
    s().restoreTarget("t:A:", parked, 3);
    expect(s().lines.map((l) => [l.menuItemId, l.quantity])).toEqual([["m-y", 1], ["m-x", 3]]);
    expect(s().lines[1].lineId).not.toBe("old");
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

describe("coperto stays one row", () => {
  beforeEach(() => useTicketStore.setState(initial, true));
  const coperto = { id: "m-cop", name: "Coperto", price: 1.5, is_coperto: true };
  const s = () => useTicketStore.getState();

  it("+ on the coperto from the menu raises the covers line", () => {
    s().setCopertoLine(coperto, 4);
    s().addItem(coperto);
    const lines = s().lines;
    expect(lines).toHaveLength(1);
    expect(lines[0].quantity).toBe(5);
    expect(lines[0].coperto).toBe(true);
  });

  it("+ on the coperto with no covers line yet makes a flagged one", () => {
    s().addItem(coperto);
    s().addItem(coperto);
    const lines = s().lines;
    expect(lines).toHaveLength(1);
    expect(lines[0].quantity).toBe(2);
    expect(lines[0].coperto).toBe(true);
  });
});

describe("long press on the menu: one new piece, already varied", () => {
  beforeEach(() => useTicketStore.setState(initial, true));
  const pizza = { id: "m-1202", name: "1202", price: 8, codice: "1202" };
  const noMozzarella: SelectedModifier = {
    ingredientId: "moz", name: "Mozzarella", priceAdjustment: 0, isRemoval: true,
  };
  const s = () => useTicketStore.getState();

  it("goes on an empty order in one step", () => {
    s().addItem(pizza, { modifiers: [noMozzarella], notes: ["Ben cotta"], basePrice: null });
    const lines = s().lines;
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      quantity: 1, unitPrice: 8, codice: "1202",
      modifiers: [noMozzarella], notes: ["Ben cotta"],
    });
    expect(lines[0].priceOverridden).toBeFalsy();
  });

  it("leaves the pieces already on the order alone", () => {
    s().addItem(pizza);
    const before = s().lines[0];
    s().addItem(pizza, { modifiers: [noMozzarella], notes: [], basePrice: null });
    expect(s().lines).toHaveLength(2);
    expect(s().lines[0]).toEqual(before);
    expect(s().lines[1].modifiers).toEqual([noMozzarella]);
  });

  it("a hand price marks only the new piece", () => {
    s().addItem(pizza, { modifiers: [], notes: [], basePrice: 6 });
    expect(s().lines[0]).toMatchObject({ unitPrice: 6, priceOverridden: true });
  });
});
