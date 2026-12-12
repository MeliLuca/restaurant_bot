import { beforeEach, describe, expect, it } from "vitest";
import { lineToDecrement, useTicketStore, type SelectedModifier } from "./ticket-store";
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
