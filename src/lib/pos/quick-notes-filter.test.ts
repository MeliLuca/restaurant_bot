import { describe, expect, it } from "vitest";
import { notesForCategory } from "./variation-selection";

const notes = ["Prima", "Ben cotta", "Con ghiaccio", "Insieme"];
const cats: Record<string, string[]> = {
  "Ben cotta": ["pizze"],
  "Con ghiaccio": ["bibite", "long"],
  Insieme: [],
};

describe("notesForCategory", () => {
  it("offers notes with no categories everywhere", () => {
    expect(notesForCategory(notes, cats, "dolci")).toEqual(["Prima", "Insieme"]);
  });

  it("offers a categorized note only on its categories", () => {
    expect(notesForCategory(notes, cats, "pizze")).toEqual([
      "Prima",
      "Ben cotta",
      "Insieme",
    ]);
    expect(notesForCategory(notes, cats, "long")).toEqual([
      "Prima",
      "Con ghiaccio",
      "Insieme",
    ]);
  });

  it("offers only uncategorized notes when the dish category is unknown", () => {
    expect(notesForCategory(notes, cats, null)).toEqual(["Prima", "Insieme"]);
    expect(notesForCategory(notes, cats, undefined)).toEqual(["Prima", "Insieme"]);
  });

  it("keeps a note already on the line even outside the filter, in list order", () => {
    expect(notesForCategory(notes, cats, "bibite", ["Ben cotta"])).toEqual([
      "Prima",
      "Ben cotta",
      "Con ghiaccio",
      "Insieme",
    ]);
  });

  it("ignores current entries that are not note rapide (custom text)", () => {
    expect(notesForCategory(notes, cats, "dolci", ["senza sale"])).toEqual([
      "Prima",
      "Insieme",
    ]);
  });
});
