import { describe, expect, it } from "vitest";
import type { RestaurantSettings } from "@/lib/database.types";
import { layoutTicket } from "./layout";
import { createBlock, standardTemplate } from "./template";
import type { ProductionTicket } from "./types";

// Compact slip rows (user request 2026-12-18): section title once, head +
// ingredients on one row, wrapped under the ingredients, no blank lines.
const company = { business_name: "X" } as RestaurantSettings;
const meta = { ticketNumber: 1, tableName: "5", subtable: null, customerName: null, serverName: null, openedAt: "2026-12-18T12:00:00Z", covers: null, pickupAt: null };

const print = (lines: ProductionTicket["lines"]) => {
  const doc = layoutTicket(
    { ...standardTemplate("COMANDA"), blocks: [createBlock("items", "COMANDA")] },
    { kind: "CUCINA", meta, company, lines },
    company,
    "80mm",
  );
  return { texts: doc.lines.map((l) => l.text), cols: doc.lines.map((l) => l.cols) };
};

const pz = (quantity: number, name: string, ingredients: string[], modifiers: string[] = []) =>
  ({ quantity, name, ingredients, modifiers, section: "PIZZE" as const });

describe("compact slip rows", () => {
  // User correction 2026-12-18: no column — ingredients right after the head,
  // continuation lines with a short indent (modifierIndent, 3 on COMANDA).
  it("section title once, ingredients right after the head, blank line between products", () => {
    const { texts } = print([pz(3, "BASE", ["salsiccia", "friarielli"]), pz(2, "* BIANCA *", ["patate"])]);
    expect(texts).toEqual([
      "PIZZE",
      "3  BASE SALSICCIA, FRIARIELLI",
      "",
      "2  * BIANCA * PATATE",
    ]);
  });

  it("blank line between every product, also plain ones and across sections, none at the end", () => {
    const { texts } = print([
      { quantity: 2, name: "Tagliata", modifiers: [] },
      { quantity: 1, name: "Patatine", modifiers: [] },
      pz(1, "BASE", ["funghi"]),
    ]);
    expect(texts).toEqual([" 2 TAGLIATA", "", " 1 PATATINE", "", "PIZZE", "1  BASE FUNGHI"]);
  });

  it("wraps with a short indent, filling the line, never past the columns", () => {
    const ing = ["prosciutto cotto", "salamino piccante", "funghi champignon", "gorgonzola dolce", "olive taggiasche", "rucola"];
    const { texts, cols } = print([pz(1, "BASE", ing)]);
    expect(texts[1].startsWith("1  BASE PROSCIUTTO COTTO, SALAMINO PICCANTE,")).toBe(true);
    for (const t of texts.slice(2)) {
      expect(t.startsWith("   ")).toBe(true);
      expect(t.startsWith("    ")).toBe(false);
    }
    texts.forEach((t, i) => expect(t.length).toBeLessThanOrEqual(cols[i]));
  });

  it("note under the compact row, short indent", () => {
    const { texts } = print([pz(1, "BASE", ["funghi"], ["ben cotta"])]);
    expect(texts).toEqual(["PIZZE", "1  BASE FUNGHI", "   * BEN COTTA *"]);
  });

  it("new title when the section changes", () => {
    const { texts } = print([pz(1, "BASE", ["funghi"]), { ...pz(1, "INSALATA", ["misticanza"]), section: "INSALATE" }]);
    expect(texts.filter((t) => t === "PIZZE" || t === "INSALATE")).toEqual(["PIZZE", "INSALATE"]);
  });

  it("plain lines unchanged", () => {
    const { texts } = print([{ quantity: 2, name: "Tagliata", modifiers: ["no rucola"] }]);
    expect(texts).toEqual([" 2 TAGLIATA", "   * NO RUCOLA *"]);
  });
});
