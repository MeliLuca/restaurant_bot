import { describe, expect, it } from "vitest";
import { buildCustomSpec, dishesOf, splitShare } from "./spec";
import { proposal } from "./proposal-fixture";

describe("buildCustomSpec", () => {
  it("snapshots the request of a variation-mode line", () => {
    const p = proposal();
    expect(buildCustomSpec(p, "variation", "search")).toEqual({
      v: 1,
      origin: "search",
      mode: "variation",
      categoryId: "c-pizze",
      categoryName: "Pizza",
      sourceText: p.sourceText,
      ingredients: [
        { id: "pom", name: "Pomodoro", implied: true },
        { id: "moz", name: "Mozzarella", implied: true },
        { id: "burrata", name: "Burrata", implied: false },
        { id: "crudo", name: "Prosciutto crudo", implied: false },
        { id: null, name: "nduja", implied: false },
      ],
      base: { menuItemId: "m-bc", name: "Burrata e crudo", price: 9 },
      added: [{ id: "pist", name: "Pistacchio" }],
      removed: [{ id: "bas", name: "Basilico" }],
      overlap: 0.6,
      proposedPrice: 10.5,
    });
  });

  it("keeps the variations in custom mode too", () => {
    const s = buildCustomSpec(proposal(), "custom", "ai");
    expect(s.mode).toBe("custom");
    expect(s.origin).toBe("ai");
    expect(s.added).toEqual([{ id: "pist", name: "Pistacchio" }]);
    expect(s.removed).toEqual([{ id: "bas", name: "Basilico" }]);
  });

  it("is a frozen copy: later changes to the proposal don't reach it", () => {
    const p = proposal();
    const s = buildCustomSpec(p, "variation", "search");
    p.ingredients.push({ name: "Olive", written: "olive", ingredientId: "oli", implied: false });
    p.ingredients[2].name = "changed";
    p.modifiers.length = 0;
    expect(s.ingredients).toHaveLength(5);
    expect(s.ingredients[2].name).toBe("Burrata");
    expect(s.added).toHaveLength(1);
  });
});

describe("splitting a su misura line into fractions", () => {
  const s = buildCustomSpec(proposal(), "custom", "search");

  it("a plain row is quantity dishes; an old-style fraction row 1/fraction_of", () => {
    expect(dishesOf(s, 2, null)).toBe(2);
    expect(dishesOf(s, 1, 3)).toBeCloseTo(1 / 3, 12);
  });

  it("a 2× line divided by 2 keeps 2 dishes in total", () => {
    const share = splitShare(s, 2, null, 2);
    expect(dishesOf(share, 1, 2) * 2).toBeCloseTo(2, 12);
  });

  it("a half divided again by 3 keeps its half dish", () => {
    const half = splitShare(s, 1, null, 2);
    const third = splitShare(half, 1, 2, 3);
    expect(dishesOf(third, 1, 3) * 3).toBeCloseTo(0.5, 12);
  });

  it("leaves the original snapshot untouched", () => {
    splitShare(s, 2, null, 2);
    expect(s.dishesPerUnit).toBeUndefined();
  });
});
