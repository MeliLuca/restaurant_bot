import { describe, expect, it } from "vitest";
import { buildCustomSpec } from "./spec";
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
