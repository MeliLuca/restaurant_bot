import { describe, expect, it } from "vitest";
import { customDishStats } from "./aggregate";
import type { AnalyticsOrder } from "@/lib/analytics-api";
import { splitShare, type CustomSpec } from "@/lib/custom-dish/spec";

type Ing = CustomSpec["ingredients"][number];
const crudo: Ing = { id: "crudo", name: "Prosciutto crudo", implied: false };
const pom: Ing = { id: "pom", name: "Pomodoro", implied: true };
const moz: Ing = { id: "moz", name: "Mozzarella", implied: true };

function spec(over: Partial<CustomSpec> = {}): CustomSpec {
  return {
    v: 1, origin: "search", mode: "custom",
    categoryId: "c-piadine", categoryName: "Piadina", sourceText: "",
    ingredients: [crudo],
    base: { menuItemId: "m-sap", name: "Saporita", price: 6.5 },
    added: [{ id: "crudo", name: "Prosciutto crudo" }], removed: [],
    overlap: 0.5, proposedPrice: 6.5,
    ...over,
  };
}

let seq = 0;
function line(
  s: CustomSpec | null,
  o: { qty?: number; price?: number; fraction?: number; at?: string } = {},
) {
  return {
    id: `i${++seq}`, quantity: o.qty ?? 1, unit_price: o.price ?? 6.5,
    fraction_of: o.fraction ?? null, created_at: o.at ?? "2026-12-01T20:00:00Z",
    custom_spec: s,
  };
}
const order = (items: ReturnType<typeof line>[], status = "paid") =>
  ({ id: `o${++seq}`, status, order_items: items }) as unknown as AnalyticsOrder;

describe("customDishStats", () => {
  it("groups the same category + ingredients, both modes", () => {
    const r = customDishStats([
      order([line(spec(), { qty: 2 }), line(spec({ mode: "variation" }), { qty: 1, price: 8 })]),
    ]);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({
      categoryName: "Piadina", ingredients: ["Prosciutto crudo"],
      count: 3, customCount: 2, variationCount: 1, revenue: 21,
    });
  });

  it("another category is another group", () => {
    const r = customDishStats([
      order([line(spec()), line(spec({ categoryId: "c-pizze", categoryName: "Pizza" }))]),
    ]);
    expect(r).toHaveLength(2);
  });

  it("unknown ingredients group by normalized name, first spelling shown", () => {
    const r = customDishStats([
      order([
        line(spec({ ingredients: [crudo, { id: null, name: "Nduja", implied: false }] })),
        line(spec({ ingredients: [{ id: null, name: "nduja ", implied: false }, crudo] })),
      ]),
    ]);
    expect(r).toHaveLength(1);
    expect(r[0].count).toBe(2);
    expect(r[0].ingredients).toEqual(["Prosciutto crudo", "Nduja"]);
  });

  it("implied ingredients don't split groups", () => {
    const r = customDishStats([
      order([line(spec({ ingredients: [pom, moz, crudo] })), line(spec())]),
    ]);
    expect(r).toHaveLength(1);
    expect(r[0].ingredients).toEqual(["Prosciutto crudo"]);
  });

  it("a line split in 3 fractions counts as one dish, full revenue", () => {
    const s = spec();
    const r = customDishStats([
      order([
        line(s, { fraction: 3, price: 3.34 }),
        line(s, { fraction: 3, price: 3.33 }),
        line(s, { fraction: 3, price: 3.33 }),
      ]),
    ]);
    expect(r[0].count).toBeCloseTo(1, 10);
    expect(r[0].revenue).toBe(10);
  });

  it("ignores cancelled orders and lines without a snapshot", () => {
    const r = customDishStats([
      order([line(spec())], "cancelled"),
      order([line(null)], "open"),
    ]);
    expect(r).toEqual([]);
  });

  it("open orders count (their lines went to the kitchen)", () => {
    expect(customDishStats([order([line(spec())], "open")])).toHaveLength(1);
  });

  it("closest = most frequent base, ties to the most recent; lines from its latest snapshot", () => {
    const gust = { menuItemId: "m-gus", name: "Gustosa", price: 6.5 };
    const r = customDishStats([
      order([
        line(spec(), { at: "2026-12-01T20:00:00Z" }),
        line(spec({ base: gust, removed: [{ id: "x", name: "X" }] }), { at: "2026-12-03T20:00:00Z" }),
      ]),
    ]);
    expect(r[0].closest).toEqual({ name: "Gustosa", lines: 2 });
    expect(r[0].lastAt).toBe("2026-12-03T20:00:00Z");

    const r2 = customDishStats([
      order([
        line(spec(), { at: "2026-12-01T20:00:00Z" }),
        line(spec(), { at: "2026-12-02T20:00:00Z" }),
        line(spec({ base: gust }), { at: "2026-12-03T20:00:00Z" }),
      ]),
    ]);
    expect(r2[0].closest).toEqual({ name: "Saporita", lines: 1 });
  });

  it("sorts by count, then revenue", () => {
    const pizza = { categoryId: "c-pizze", categoryName: "Pizza" };
    const bru = { categoryId: "c-bru", categoryName: "Bruschetta" };
    const r = customDishStats([
      order([
        line(spec(pizza), { price: 9 }),
        line(spec(), { qty: 2 }),
        line(spec(bru), { price: 4 }),
      ]),
    ]);
    expect(r.map((g) => g.categoryName)).toEqual(["Piadina", "Pizza", "Bruschetta"]);
  });
  it("a 2× line divided by 2 still counts 2 dishes", () => {
    const share = splitShare(spec(), 2, null, 2);
    const r = customDishStats([
      order([line(share, { fraction: 2, price: 6.5 }), line(share, { fraction: 2, price: 6.5 })]),
    ]);
    expect(r[0].count).toBe(2);
    expect(r[0].revenue).toBe(13);
  });

  it("six sixths add up to exactly one dish", () => {
    const share = splitShare(spec(), 1, null, 6);
    const r = customDishStats([
      order(Array.from({ length: 6 }, () => line(share, { fraction: 6, price: 1.08 }))),
    ]);
    expect(r[0].count).toBe(1);
    expect(r[0].customCount).toBe(1);
  });
});
