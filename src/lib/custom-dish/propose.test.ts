import { describe, expect, it } from "vitest";
import type { Category } from "@/lib/database.types";
import type { MenuItemView } from "@/lib/menu-display";
import { proposeCustomDish, rankCandidates, variationFor, type DishData } from "./propose";

const cat = (id: string, name: string) => ({ id, name }) as unknown as Category;
const ing = (id: string, name: string, price: number) => ({ id, name, price });

const pomodoro = ing("pomodoro", "Pomodoro", 0);
const mozzarella = ing("mozzarella", "Mozzarella", 0);
const burrata = ing("burrata", "Burrata", 3);
const crudo = ing("crudo", "Prosciutto crudo", 2.5);
const pistacchio = ing("pistacchio", "Granella di pistacchio", 1.5);
const salame = ing("salame", "Salame", 2);

const item = (id: string, cat_id: string, name: string, price: number) =>
  ({ id, category_id: cat_id, name, codice: null, price, ingredients: [] }) as unknown as MenuItemView;

function data(
  items: MenuItemView[],
  byItem: Record<string, ReturnType<typeof ing>[]>,
): DishData {
  return {
    categories: [cat("c-pizze", "Pizze"), cat("c-piadine", "Piadine")],
    items,
    variations: {
      pantry: [burrata, crudo, pistacchio, salame, pomodoro, mozzarella],
      byItem,
      quickNotes: [],
    },
  };
}

const base = [pomodoro, mozzarella];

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
    // both need one line (add salame); asked is a pizza: pomodoro mozzarella salame
    // x (price 8) → +2 = 10 drift 200 ; y (price 9.5) → +2 = 11.5 drift 200 ... use removal-free
    // make drift differ: z has a free addition? use a different pantry price via asked crudo (2.5)
    const d = data(
      [item("x", "c-pizze", "X", 8), item("y", "c-pizze", "Y", 8)],
      { x: [...base, burrata], y: [...base, crudo] },
    );
    // asked burrata+crudo: x adds crudo (2.5), y adds burrata (3) → x drift smaller
    const r = rankCandidates(["burrata", "crudo"], [], ["c-pizze"], d);
    expect(r.map((c) => c.lines)).toEqual([1, 1]);
    expect(r[0].drift).toBeLessThan(r[1].drift);
    expect(r[0].item.id).toBe("x");
  });

  it("tie on lines and drift: more expensive wins", () => {
    const d = data(
      [item("p", "c-pizze", "P", 7), item("q", "c-pizze", "Q", 9)],
      { p: [...base, burrata], q: [...base, burrata] },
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
});
