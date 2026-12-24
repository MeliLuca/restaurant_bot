import { describe, expect, it } from "vitest";
import { unitPriceWithModifiers } from "@/lib/money";
import {
  addablePantry,
  addPortion,
  EMPTY_VARIATIONS,
  seedVariations,
  toggleAddition,
  toggleDouble,
  toggleRemoval,
  variationPricePreview,
  variationsToModifiers,
  type VariationState,
} from "./variation-selection";

const opt = (name: string, price: number) => ({ id: name, name, price });
const pantry = [
  opt("abbondante mozzarella", 1.3),
  opt("gorgonzola", 1.5),
  opt("mozzarella", 1.5),
  opt("radicchio", 2),
  opt("radicchio tardivo", 2.5),
];
const dish = [opt("gorgonzola", 1.5), opt("mozzarella", 1.5)];
const picker = (state: VariationState, query = "") => addablePantry(pantry, dish, state, query, 8);
const added = (...addedIds: string[]): VariationState => ({ removedIds: [], addedIds });

describe("an ingredient added twice", () => {
  it("search offers the second portion, then nothing more", () => {
    expect(picker(EMPTY_VARIATIONS, "radic").matches.map((m) => m.name)).toEqual(["radicchio", "radicchio tardivo"]);
    const once = addPortion(EMPTY_VARIATIONS, "radicchio");
    expect(picker(once, "radic").matches.map((m) => m.name)).toEqual(["abbondante radicchio", "radicchio tardivo"]);
    const twice = addPortion(once, "radicchio");
    expect(twice.addedIds).toEqual(["radicchio", "radicchio"]);
    expect(picker(twice, "radic").matches.map((m) => m.name)).toEqual(["radicchio tardivo"]);
  });

  it("the picked row shows both portions and their list price", () => {
    expect(picker(added("radicchio")).picked).toEqual([{ ...opt("radicchio", 2), doubled: false, canDouble: true }]);
    expect(picker(added("radicchio", "radicchio")).picked).toEqual([{ ...opt("radicchio", 4), doubled: true, canDouble: true }]);
  });

  it("Abbondante switches between one and two, the X takes off both", () => {
    const twice = toggleDouble(added("noci", "radicchio"), "radicchio");
    expect(twice.addedIds).toEqual(["noci", "radicchio", "radicchio"]);
    expect(toggleDouble(twice, "radicchio").addedIds).toEqual(["noci", "radicchio"]);
    expect(toggleAddition(twice, "radicchio").addedIds).toEqual(["noci"]);
  });

  it("is charged twice, on the diminishing scale", () => {
    const mods = variationsToModifiers(dish, pantry, added("radicchio", "radicchio"));
    expect(mods.map((m) => [m.name, m.priceAdjustment])).toEqual([["radicchio", 2], ["radicchio", 2]]);
    expect(unitPriceWithModifiers(7, mods)).toBe(10.6);
    // one ingredient, as the tab counts it
    expect(variationPricePreview(7, mods)).toMatchObject({ addedCount: 1, linearExtras: 4, surcharge: 3.6, total: 10.6 });
  });

  it("reopening the line finds both portions", () => {
    expect(seedVariations(variationsToModifiers(dish, pantry, added("radicchio", "radicchio")))).toEqual(added("radicchio", "radicchio"));
  });
});

describe("more of an ingredient the dish already has", () => {
  it("is offered as abbondante, once, and charged", () => {
    expect(picker(EMPTY_VARIATIONS, "gorg").matches).toEqual([{ ...opt("gorgonzola", 1.5), name: "abbondante gorgonzola" }]);
    expect(picker(added("gorgonzola"), "gorg").matches).toEqual([]);
    expect(picker(added("gorgonzola")).picked).toEqual([
      { ...opt("gorgonzola", 1.5), name: "abbondante gorgonzola", doubled: false, canDouble: false },
    ]);
    expect(variationsToModifiers(dish, pantry, added("gorgonzola"))).toEqual([
      { ingredientId: "gorgonzola", name: "abbondante gorgonzola", priceAdjustment: 1.5, isRemoval: false },
    ]);
  });

  it("is found by typing the word too", () => {
    expect(picker(EMPTY_VARIATIONS, "abbondante gor").matches.map((m) => m.id)).toEqual(["gorgonzola"]);
  });

  it("never on the dish both removed and added", () => {
    const removed = toggleRemoval(EMPTY_VARIATIONS, "gorgonzola");
    expect(picker(removed, "gorg").matches).toEqual([]);
    expect(toggleRemoval(added("gorgonzola", "radicchio"), "gorgonzola")).toEqual({ removedIds: ["gorgonzola"], addedIds: ["radicchio"] });
  });
});

describe("an ingredient with its own 'abbondante' in the pantry", () => {
  it("keeps the house price: no second way to double it", () => {
    expect(picker(EMPTY_VARIATIONS, "mozz").matches.map((m) => [m.name, m.price])).toEqual([["abbondante mozzarella", 1.3]]);
    const onBianca = addablePantry(pantry, [], added("mozzarella"), "mozz", 8);
    expect(onBianca.matches.map((m) => [m.name, m.price])).toEqual([["abbondante mozzarella", 1.3]]);
    expect(onBianca.picked[0]).toMatchObject({ name: "mozzarella", doubled: false, canDouble: false });
  });

  it("Enter on a plain search still takes the ingredient, not its 'abbondante'", () => {
    const names = (added: VariationState) => addablePantry(pantry, [], added, "mozz", 8).matches.map((m) => m.name);
    expect(names(EMPTY_VARIATIONS)).toEqual(["mozzarella", "abbondante mozzarella"]);
  });

  it("the pantry's own 'abbondante' row can't be doubled", () => {
    expect(picker(added("abbondante mozzarella")).picked[0].canDouble).toBe(false);
    expect(picker(added("abbondante mozzarella"), "mozz").matches).toEqual([]);
  });
});
