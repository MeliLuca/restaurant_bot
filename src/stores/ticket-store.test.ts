import { beforeEach, describe, expect, it } from "vitest";
import { lastLineOf, lineToDecrement, linesFor, unsentKeys, useTicketStore, type SelectedModifier } from "./ticket-store";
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

describe("one row per piece", () => {
  beforeEach(() => useTicketStore.setState(initial, true));

  const diavola = { id: "m-dia", name: "Diavola", price: 8 };
  const margherita = { id: "m-mar", name: "Margherita", price: 6 };
  const coperto = { id: "m-cop", name: "Coperto", price: 1.5 };
  const noFunghi: SelectedModifier = {
    ingredientId: "fun", name: "Funghi", priceAdjustment: 0, isRemoval: true,
  };
  const s = () => useTicketStore.getState();

  it("addPiece never merges", () => {
    s().addPiece(diavola);
    s().addPiece(diavola);
    s().addPiece(diavola);
    const lines = s().lines;
    expect(lines).toHaveLength(3);
    expect(lines.every((l) => l.quantity === 1)).toBe(true);
  });

  it("repeatLine inserts a copy right after", () => {
    s().addPiece(margherita);
    s().addPiece(diavola);
    const b = s().lines[1];
    s().setLineModifiers(b.lineId, [noFunghi], ["Prima"]);
    s().addPiece(margherita);
    s().repeatLine(b.lineId);
    const lines = s().lines;
    expect(lines.map((l) => l.menuItemId)).toEqual(["m-mar", "m-dia", "m-dia", "m-mar"]);
    expect(lines[2].lineId).not.toBe(b.lineId);
    expect(lines[2].modifiers).toEqual([noFunghi]);
    expect(lines[2].notes).toEqual(["Prima"]);
    expect(lines[2].quantity).toBe(1);
  });

  it("repeatLine copies one piece of a multi-piece row", () => {
    s().addLines([{ menuItemId: diavola.id, name: "Diavola", unitPrice: 8, quantity: 3, modifiers: [] }]);
    s().repeatLine(s().lines[0].lineId);
    const lines = s().lines;
    expect(lines.map((l) => l.quantity)).toEqual([3, 1]);
  });

  it("repeatLine on the coperto bumps its quantity", () => {
    s().setCopertoLine(coperto, 2);
    s().repeatLine(s().lines[0].lineId);
    const lines = s().lines;
    expect(lines).toHaveLength(1);
    expect(lines[0].quantity).toBe(3);
  });

  it("lastLineOf returns the newest row of the dish", () => {
    s().addPiece(diavola);
    s().addPiece(margherita);
    s().addPiece(diavola);
    const lines = s().lines;
    expect(lastLineOf(lines, diavola.id)?.lineId).toBe(lines[2].lineId);
    expect(lastLineOf(lines, "nope")).toBeUndefined();
  });
});

describe("lineToDecrement", () => {
  beforeEach(() => useTicketStore.setState(initial, true));
  const diavola = { id: "m-dia", name: "Diavola", price: 8 };
  const s = () => useTicketStore.getState();

  it("a − after a hand-priced piece takes from a plain piece", () => {
    s().addPiece(diavola);
    s().addPiece(diavola);
    s().setLinePrice(s().lines[1].lineId, 6);
    const line = lineToDecrement(s().lines, diavola.id);
    expect(line?.priceOverridden).toBeFalsy();
    expect(line?.lineId).toBe(s().lines[0].lineId);
  });

  it("falls back to the most recent line of the dish", () => {
    s().addPiece(diavola);
    s().setLineModifiers(s().lines[0].lineId, [], ["Prima"]);
    expect(lineToDecrement(s().lines, diavola.id)?.notes).toEqual(["Prima"]);
  });

  it("takes the newest plain piece when there are several", () => {
    s().addPiece(diavola);
    s().addPiece(diavola);
    expect(lineToDecrement(s().lines, diavola.id)?.lineId).toBe(s().lines[1].lineId);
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

describe("coperto stays one row", () => {
  beforeEach(() => useTicketStore.setState(initial, true));
  const coperto = { id: "m-cop", name: "Coperto", price: 1.5, is_coperto: true };
  const s = () => useTicketStore.getState();

  it("+ on the coperto from the menu raises the covers line", () => {
    s().setCopertoLine(coperto, 4);
    s().addPiece(coperto);
    const lines = s().lines;
    expect(lines).toHaveLength(1);
    expect(lines[0].quantity).toBe(5);
    expect(lines[0].coperto).toBe(true);
  });

  it("+ on the coperto with no covers line yet makes a flagged one", () => {
    s().addPiece(coperto);
    s().addPiece(coperto);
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
    s().addPiece(pizza, { modifiers: [noMozzarella], notes: ["Ben cotta"], basePrice: null });
    const lines = s().lines;
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      quantity: 1, unitPrice: 8, codice: "1202",
      modifiers: [noMozzarella], notes: ["Ben cotta"],
    });
    expect(lines[0].priceOverridden).toBeFalsy();
  });

  it("leaves the pieces already on the order alone", () => {
    s().addPiece(pizza);
    const before = s().lines[0];
    s().addPiece(pizza, { modifiers: [noMozzarella], notes: [], basePrice: null });
    expect(s().lines).toHaveLength(2);
    expect(s().lines[0]).toEqual(before);
    expect(s().lines[1].modifiers).toEqual([noMozzarella]);
  });

  it("a hand price marks only the new piece", () => {
    s().addPiece(pizza, { modifiers: [], notes: [], basePrice: 6 });
    expect(s().lines[0]).toMatchObject({ unitPrice: 6, priceOverridden: true });
  });
});
