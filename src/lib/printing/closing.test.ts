import { describe, expect, it } from "vitest";
import type { StatsOrder } from "@/lib/stats-api";
import { buildClosingReport, renderClosingReport } from "./closing";

const line = (menuItemId: string, categoryId: string | null, quantity: number, unitPrice: number) => ({
  menu_item_id: menuItemId,
  quantity,
  unit_price: unitPrice,
  menu_items: categoryId ? { name: menuItemId, category_id: categoryId } : null,
});

const order = (status: string, total: number, items: ReturnType<typeof line>[]) =>
  ({ status, total, subtotal: total, tax: 0, order_type: "dine_in", order_items: items }) as unknown as StatsOrder;

const names = new Map([
  ["pizze", "Pizze"],
  ["bibite", "Bibite"],
]);

describe("buildClosingReport", () => {
  it("splits paid + open by category, skips cancelled", () => {
    const report = buildClosingReport(
      [
        order("paid", 19, [line("margherita", "pizze", 2, 7), line("coca", "bibite", 1, 5)]),
        order("open", 8, [line("diavola", "pizze", 1, 8)]),
        order("cancelled", 50, [line("margherita", "pizze", 10, 5)]),
      ],
      names,
    );
    expect(report.categories).toEqual([
      { name: "Pizze", quantity: 3, revenue: 22 },
      { name: "Bibite", quantity: 1, revenue: 5 },
    ]);
    expect(report.total).toBe(27);
    expect(report.categoriesTotal).toBe(27);
    expect(report.difference).toBe(0);
    expect(report.paidTotal).toBe(19);
    expect(report.openTotal).toBe(8);
    expect(report.openCount).toBe(1);
    expect(report.cancelledCount).toBe(1);
  });

  it("labels a missing category Altro and surfaces a total mismatch", () => {
    const report = buildClosingReport([order("paid", 10, [line("x", null, 1, 9.5)])], names);
    expect(report.categories[0].name).toBe("Altro");
    expect(report.difference).toBe(0.5);
  });

  it("renders a slip without throwing on both paper sizes", () => {
    const report = buildClosingReport([order("paid", 7, [line("m", "pizze", 1, 7)])], names);
    for (const paperSize of ["80mm", "58mm"] as const) {
      const buf = renderClosingReport(report, {
        dayStart: new Date(2026, 11, 12, 6),
        printedAt: new Date(2026, 11, 13, 0, 30),
        paperSize,
      });
      expect(buf.toString("latin1")).toContain("TOTALE SERATA");
    }
  });
});
