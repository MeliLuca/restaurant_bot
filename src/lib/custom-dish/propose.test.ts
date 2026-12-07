import { describe, expect, it } from "vitest";
import { proposeCustomDish, rankCandidates, variationFor } from "./propose";

import {
  base, burrata, crudo, data, ing, item, salame,
} from "./test-fixture";


describe("rankCandidates / proposeCustomDish", () => {
  it("fewest lines wins", () => {
    const d = data(
      [item("a", "c-pizze", "A", 9), item("b", "c-pizze", "B", 6)],
      { a: [...base, burrata, crudo], b: base },
    );
    const r = rankCandidates(["burrata", "crudo", "pistacchio"], [], ["c-pizze"], d);
    expect(r[0].item.id).toBe("a");
    expect(r[0].lines).toBe(1);
    expect(r[1].lines).toBeGreaterThan(1);
  });

  it("tie on lines: smaller drift wins", () => {
    // both need one line; asked burrata+crudo: x adds crudo (2.5), y adds burrata (3)
    const d = data(
      [item("x", "c-pizze", "X", 8), item("y", "c-pizze", "Y", 8)],
      { x: [...base, burrata], y: [...base, crudo] },
    );
    const r = rankCandidates(["burrata", "crudo"], [], ["c-pizze"], d);
    expect(r.map((c) => c.lines)).toEqual([1, 1]);
    expect(r[0].drift).toBeLessThan(r[1].drift);
    expect(r[0].item.id).toBe("x");
  });

  it("tie on lines and drift: more expensive wins", () => {
    const d = data(
      // different dishes (same ingredients would be sizes of one dish)
      [item("p", "c-pizze", "P", 7), item("q", "c-pizze", "Q", 9)],
      { p: [...base, burrata, salame], q: [...base, burrata, ing("olive", "Olive", 2)] },
    );
    const r = rankCandidates(["burrata", "crudo"], [], ["c-pizze"], d);
    expect(r[0].lines).toBe(r[1].lines);
    expect(r[0].drift).toBe(r[1].drift);
    expect(r[0].item.id).toBe("q");
    expect(r[0].price).toBeGreaterThan(r[1].price);
  });

  it("fuori menù under threshold keeps the winner's price", () => {
    const d = data([item("a", "c-pizze", "A", 6)], { a: [...base, salame] });
    const p = proposeCustomDish(
      { categoryIds: ["c-pizze"], phrases: ["burrata", "crudo", "pistacchio"] },
      d,
      0.9,
    )!;
    expect(p.mode).toBe("custom");
    expect(p.price).toBe(variationFor(d.items[0], rankCandidates(["burrata", "crudo", "pistacchio"], [], ["c-pizze"], d)[0].asked, d).price);
    expect(p.base.allowsVariations).toBe(true);
  });

  it("non-variation dishes are never bases", () => {
    const d = data(
      [item("perfect", "c-pizze", "Perfect", 10), item("other", "c-pizze", "Other", 6)],
      { other: base },
    );
    // "perfect" has no byItem key
    const p = proposeCustomDish({ categoryIds: ["c-pizze"], phrases: ["burrata"] }, d, 0)!;
    expect(p.base.menuItemId).toBe("other");
  });

  it("all categories when categoryIds is null", () => {
    const d = data(
      [item("pz", "c-pizze", "Pz", 6), item("pi", "c-piadine", "Pi", 6)],
      { pz: base, pi: [crudo] },
    );
    const p = proposeCustomDish({ categoryIds: null, phrases: ["crudo"] }, d, 0)!;
    expect(p.base.menuItemId).toBe("pi");
    expect(p.categoryId).toBe("c-piadine");
  });

  it("unknown word kept", () => {
    const d = data([item("a", "c-pizze", "A", 6)], { a: base });
    const p = proposeCustomDish({ categoryIds: ["c-pizze"], phrases: ["burrata", "xyz"] }, d, 0)!;
    expect(p).not.toBeNull();
    expect(p.ingredients).toContainEqual(
      expect.objectContaining({ name: "xyz", ingredientId: null }),
    );
  });

  it("null when nothing known is asked, or no candidates", () => {
    const d = data([item("a", "c-pizze", "A", 6)], { a: base });
    expect(proposeCustomDish({ categoryIds: ["c-pizze"], phrases: ["xyz"] }, d, 0)).toBeNull();
    expect(proposeCustomDish({ categoryIds: ["c-piadine"], phrases: ["burrata"] }, d, 0)).toBeNull();
  });

  it("ingredient only in another dish's list counts as a line and forces fuori menù", () => {
    const tartufo = ing("tartufo", "Tartufo", 0);
    const d = data(
      [item("t", "c-pizze", "T", 9), item("u", "c-pizze", "U", 9)],
      { t: [...base, tartufo], u: base },
    );
    const r = rankCandidates(["tartufo"], [], ["c-pizze"], d);
    expect(r[0].item.id).toBe("t");
    expect(r[0].unsatisfiable).toBe(0);
    expect(r[1].unsatisfiable).toBe(1);
    expect(r[1].lines).toBe(1);

    // tartufo exists only in a piadina, outside the asked category
    const only = data(
      [item("u", "c-pizze", "U", 9), item("w", "c-piadine", "W", 5)],
      { u: base, w: [tartufo] },
    );
    const p = proposeCustomDish({ categoryIds: ["c-pizze"], phrases: ["tartufo"] }, only, 0)!;
    expect(p.mode).toBe("custom");
    expect(p.price).toBe(9);
  });

  it("variation at exactly overlap === minOverlap", () => {
    const d = data([item("a", "c-pizze", "A", 6)], { a: [...base, salame] });
    const o = rankCandidates(["burrata"], [], ["c-pizze"], d)[0].overlap;
    expect(o).toBeGreaterThan(0);
    expect(o).toBeLessThan(1);
    const at = proposeCustomDish({ categoryIds: ["c-pizze"], phrases: ["burrata"] }, d, o)!;
    expect(at.mode).toBe("variation");
    const above = proposeCustomDish({ categoryIds: ["c-pizze"], phrases: ["burrata"] }, d, o + 0.01)!;
    expect(above.mode).toBe("custom");
  });

  it("several categories: the global ranking decides, not the best overlap per category", () => {
    // pizza P overlaps more (0.75) but needs 2 lines; piadina X overlaps 0.5 with 1 line
    const d = data(
      [item("p", "c-pizze", "P", 8), item("x", "c-piadine", "X", 7)],
      { p: [...base, burrata, salame], x: [burrata] },
    );
    const phrases = ["burrata", "crudo"];
    const one = (id: string) =>
      proposeCustomDish({ categoryIds: [id], phrases }, d, 0.1)!;
    expect(one("c-pizze").overlap).toBeGreaterThan(one("c-piadine").overlap);
    const both = proposeCustomDish({ categoryIds: ["c-pizze", "c-piadine"], phrases }, d, 0.1)!;
    expect(both.base.menuItemId).toBe("x");
  });

  it("no variation dish in scope: fuori menù from the closest dish when itemIngredients is given", () => {
    const own = { a: [...base, burrata], b: [...base, salame] };
    const d = data([item("a", "c-pizze", "A", 8), item("b", "c-pizze", "B", 9)], {}, own);
    const p = proposeCustomDish({ categoryIds: ["c-pizze"], phrases: ["burrata", "crudo"] }, d, 0.1)!;
    expect(p.mode).toBe("custom");
    expect(p.base.menuItemId).toBe("a");
    expect(p.base.allowsVariations).toBe(false);
    expect(p.price).toBeGreaterThan(8);
    expect(p.similar.length).toBe(2);
  });

  it("same input without itemIngredients: null", () => {
    const d = data([item("a", "c-pizze", "A", 8)], {});
    expect(
      proposeCustomDish({ categoryIds: ["c-pizze"], phrases: ["burrata", "crudo"] }, d, 0.1),
    ).toBeNull();
  });
});

describe("sizes of the same dish", () => {
  it("same category and ingredients: only the cheapest size is a candidate", () => {
    const own = [...base, crudo];
    const d = data(
      [item("big", "c-pizze", "Crudo — maxi", 12), item("small", "c-pizze", "Crudo — normale", 8)],
      { big: own, small: own },
    );
    const r = rankCandidates(["crudo", "burrata"], [], ["c-pizze"], d);
    expect(r.map((c) => c.item.id)).toEqual(["small"]);
  });

  it("different dishes tied are still ranked more expensive first", () => {
    const d = data(
      [item("p", "c-pizze", "P", 8), item("q", "c-pizze", "Q", 9)],
      { p: [...base, salame], q: [...base, salame, burrata] },
    );
    // both are kept: different ingredient sets are different dishes
    expect(rankCandidates(["crudo"], [], ["c-pizze"], d)).toHaveLength(2);
  });
});
