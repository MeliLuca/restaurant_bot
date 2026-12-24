import { describe, expect, it } from "vitest";
import type { AnalyticsOrder } from "@/lib/analytics-api";
import { modifierStats } from "./aggregate";

describe("modifierStats", () => {
  it("a double portion is one dish, with both portions' revenue", () => {
    const radicchio = { ingredient_id: "r", name: "radicchio", price_adjustment: 2, is_removal: false, ingredients: { price: 2, cost: null } };
    const line = (n: number) => ({ quantity: 1, order_item_modifiers: Array(n).fill(radicchio) });
    const orders = [{ status: "paid", order_items: [line(2), line(0)] }] as unknown as AnalyticsOrder[];
    expect(modifierStats(orders)).toEqual([
      { name: "+ radicchio", attachedQuantity: 1, attachRate: 0.5, chargedRevenue: 3.6 },
    ]);
  });
});
