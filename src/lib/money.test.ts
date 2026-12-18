import { describe, expect, it } from "vitest";
import { addedIngredientsSurcharge, modifierAmounts } from "./money";

const add = (priceAdjustment: number) => ({ priceAdjustment, isRemoval: false });
const sum = (ns: number[]) => Math.round(ns.reduce((a, b) => a + b, 0) * 100);

describe("added ingredients", () => {
  it("tapers gently", () => {
    const totals = [1, 2, 3, 4].map((n) =>
      addedIngredientsSurcharge(Array.from({ length: n }, () => add(1.5))),
    );
    expect(totals).toEqual([1.5, 2.7, 3.9, 4.9]);
  });

  it("shows amounts that add up to the surcharge", () => {
    const mods = [
      add(1),
      add(2.5),
      { priceAdjustment: 0, isRemoval: true, creditPrice: 1 },
      add(1.5),
      add(0.7),
    ];
    const amounts = modifierAmounts(mods);
    expect(sum(amounts)).toBe(Math.round(addedIngredientsSurcharge(mods) * 100));
    expect(amounts[0]).toBe(0); // swapped for the removed one
    expect(amounts[2]).toBe(0);
    expect(sum(modifierAmounts(mods, 3))).toBe(sum(amounts) * 3);
  });
});
