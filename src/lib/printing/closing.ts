// "Chiusura della serata": the night's total split by menu category, printed
// on the CASSA printer. Read-only — building or printing it never touches an
// order or a table (open tables stay open). Numbers follow the Statistiche
// serata screen (lib/stats-api.ts): every order but cancelled ones counts,
// paid and still-open shown apart.

import { EscPos, formatEuro, padRow } from "./escpos";
import { rankCategories, rankItems, summarizeNight, type StatsOrder } from "@/lib/stats-api";
import type { PaperSize } from "@/lib/database.types";

export interface ClosingCategoryRow {
  name: string;
  quantity: number;
  revenue: number;
}

export interface ClosingReport {
  categories: ClosingCategoryRow[];
  /** Σ category revenue (unit_price × quantity of every counted line) */
  categoriesTotal: number;
  /** Σ orders.total of paid + open orders */
  total: number;
  /** total − categoriesTotal; non-zero only if a bill total and its lines
   * disagree (printed as its own line rather than hidden) */
  difference: number;
  paidTotal: number;
  paidCount: number;
  openTotal: number;
  openCount: number;
  cancelledCount: number;
}

export function buildClosingReport(
  orders: StatsOrder[],
  categoryNames: Map<string, string>,
): ClosingReport {
  const summary = summarizeNight(orders);
  const categories = rankCategories(rankItems(orders)).map((c) => ({
    name: (c.categoryId && categoryNames.get(c.categoryId)) || "Altro",
    quantity: c.quantity,
    revenue: c.revenue,
  }));
  const cents = (n: number) => Math.round(n * 100);
  const categoriesCents = categories.reduce((s, c) => s + cents(c.revenue), 0);
  const totalCents = cents(summary.paidTotal) + cents(summary.openTotal);
  return {
    categories,
    categoriesTotal: categoriesCents / 100,
    total: totalCents / 100,
    difference: (totalCents - categoriesCents) / 100,
    paidTotal: summary.paidTotal,
    paidCount: summary.paidCount,
    openTotal: summary.openTotal,
    openCount: summary.openCount,
    cancelledCount: summary.cancelledCount,
  };
}

function two(n: number): string {
  return String(n).padStart(2, "0");
}

function formatDate(d: Date): string {
  return `${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()}`;
}

function formatTime(d: Date): string {
  return `${two(d.getHours())}:${two(d.getMinutes())}`;
}

/** ESC/POS bytes of the closing slip (80mm = 48 columns, 58mm = 32) */
export function renderClosingReport(
  report: ClosingReport,
  opts: { dayStart: Date; printedAt: Date; paperSize: PaperSize; restaurantName?: string },
): Buffer {
  const width = opts.paperSize === "58mm" ? 32 : 48;
  const rule = "-".repeat(width);
  const p = new EscPos().init();

  p.align("center");
  if (opts.restaurantName) p.bold(true).line(opts.restaurantName).bold(false);
  p.size(2, 2).bold(true).line("CHIUSURA").line("SERATA").size(1, 1).bold(false);
  p.line(`Serata del ${formatDate(opts.dayStart)}`);
  p.line(`Stampata il ${formatDate(opts.printedAt)} ${formatTime(opts.printedAt)}`);
  p.align("left").line(rule);

  p.bold(true).line("PER CATEGORIA").bold(false);
  if (report.categories.length === 0) p.line("Nessuna vendita");
  for (const c of report.categories) {
    p.line(padRow(`${c.quantity} x ${c.name}`, formatEuro(c.revenue), width));
  }
  if (report.difference !== 0) {
    p.line(padRow("Arrotondamenti/sconti", formatEuro(report.difference), width));
  }
  p.line(rule);

  p.size(1, 2).bold(true).line(padRow("TOTALE SERATA", formatEuro(report.total), width));
  p.size(1, 1).bold(false);
  p.line(padRow(`Incassato (${report.paidCount} conti)`, formatEuro(report.paidTotal), width));
  p.line(
    padRow(`Ancora aperto (${report.openCount} conti)`, formatEuro(report.openTotal), width),
  );
  if (report.cancelledCount > 0) {
    p.line(`Conti annullati: ${report.cancelledCount} (esclusi)`);
  }
  p.line(rule);
  return p.cut().build();
}
