import { describe, expect, it } from "vitest";
import type { Category } from "@/lib/database.types";
import type { MenuItemView } from "@/lib/menu-display";
import { buildMenuIndex, exactHits, groupByCategory, searchMenu } from "./menu-search";

const cat = (id: string, name: string, sort = 0) => ({ id, name, sort_order: sort }) as unknown as Category;
const item = (id: string, category_id: string, name: string, codice: string | null = null, ingredients: string[] = []) =>
  ({ id, category_id, name, codice, ingredients, price: 10 }) as unknown as MenuItemView;

const categories = [cat("sec", "Secondi", 1), cat("piz", "Pizze", 2), cat("bru", "Bruschette", 3), cat("pan", "Panini", 0)];
const items = [
  item("1", "pan", "Panino pollo fritto e salse"),
  item("2", "sec", "Pollo fritto con patatine"),
  item("3", "sec", "Pollo fritto"),
  item("4", "sec", "Alette di pollo", null, ["pollo fritto"]),
  item("5", "piz", "Base, radicchio, salsiccia, gorgonzola, salamino", "1244"),
  item("6", "piz", "Base, salsiccia, friarielli", "1290"),
  item("7", "piz", "Base, radicchio, salsiccia", "1203"),
  item("8", "bru", "Base, salsiccia", "1500"),
];
const index = buildMenuIndex(items, categories);
const ids = (q: string) => searchMenu(index, q).map((i) => i.id);

describe("search ranking (2026-12-11)", () => {
  it("the dish named exactly as typed comes first, then name hits, then the rest", () => {
    // exact; then name hits by listino category (Secondi before Panini); then the rest
    expect(ids("pollo fritto")).toEqual(["3", "2", "1", "4"]);
    expect(ids("Pollo Fritto")[0]).toBe("3");
  });

  it("a pizza whose toppings are exactly the typed ones comes first, base implied", () => {
    expect(ids("salsiccia radicchio")).toEqual(["7", "5"]);
    expect(ids("friarielli salsiccia")[0]).toBe("6");
    expect(ids("pizza salsiccia friarielli")).toEqual(["6"]);
  });

  it("a word inside another word does not count as a name hit", () => {
    const idx = buildMenuIndex(
      [item("a", "sec", "Anelli di cipolla"), item("b", "sec", "Pepite di pollo")],
      categories,
    );
    expect(searchMenu(idx, "poll").map((i) => i.id)).toEqual(["b", "a"]);
  });

  it("a whole word beats a word that only starts the same", () => {
    const idx = buildMenuIndex(
      [item("z1", "piz", "Base, zucchine, ricotta", "1261"), item("z2", "piz", "Stracciatella, zucca, speck", "1293")],
      categories,
    );
    expect(searchMenu(idx, "zucca").map((i) => i.id)).toEqual(["z2", "z1"]);
  });

  it("an exact codice wins", () => {
    expect(ids("1290")[0]).toBe("6");
  });

  it("no query keeps the menu order", () => {
    expect(ids("")).toEqual(items.map((i) => i.id));
  });

  it("search sections follow the best hit, not the listino", () => {
    const hits = searchMenu(index, "pollo fritto");
    expect(groupByCategory(hits, categories, true).map((s) => s.category.id)).toEqual(["sec", "pan"]);
    // a late category holding the exact hit still comes first
    const late = [cat("pan", "Panini"), cat("sec", "Secondi")];
    expect(groupByCategory(hits, late, true).map((s) => s.category.id)).toEqual(["sec", "pan"]);
    expect(groupByCategory(hits, late).map((s) => s.category.id)).toEqual(["pan", "sec"]);
  });

  it("exactHits: only the dish that is exactly what was typed", () => {
    expect(exactHits(index, "salsiccia friarielli").map((i) => i.id)).toEqual(["6"]);
    expect(exactHits(index, "salsiccia")).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: "8" })]),
    );
    expect(exactHits(index, "radicchio")).toEqual([]);
    expect(exactHits(index, "")).toEqual([]);
  });

  it("prosciutto cotto finds the pizza that just says prosciutto, as a near match", () => {
    const idx = buildMenuIndex(
      [
        item("p1", "piz", "Base, prosciutto, funghi, carciofi", "1202", ["pomodoro", "mozzarella", "prosciutto", "funghi", "carciofi"]),
        item("p2", "piz", "Base, cotto, carciofi", "1299", ["prosciutto cotto", "carciofi"]),
        item("p3", "piz", "Base, carciofi, funghi, crudo di Parma", "1213", ["carciofi", "prosciutto crudo di Parma"]),
      ],
      categories,
    );
    expect(searchMenu(idx, "carciofi prosciutto cotto").map((i) => i.id).sort()).toEqual(["p1", "p2"]);
    expect(exactHits(idx, "carciofi prosciutto cotto")).toEqual([]);
    expect(searchMenu(idx, "cotto").map((i) => i.id)).toEqual(["p2"]);
    // the crudo is never a "prosciutto cotto", but plain "prosciutto" finds it
    expect(searchMenu(idx, "carciofi prosciutto").map((i) => i.id).sort()).toEqual(["p1", "p2", "p3"]);
  });
});

describe("tè spellings (2026-12-16)", () => {
  const idx = buildMenuIndex(
    [item("t1", "sec", "TEE PESCA MEDIA"), item("t2", "sec", "TEE LIMONE PICCOLA"), item("x", "sec", "Pollo fritto")],
    categories,
  );
  it.each(["tee", "the", "tea", "tè", "thè", "te"])("'%s' finds the tè", (q) => {
    expect(searchMenu(idx, `${q} limone`).map((i) => i.id)).toEqual(["t2"]);
    expect(searchMenu(idx, q).map((i) => i.id).sort()).toEqual(["t1", "t2"]);
  });
});
