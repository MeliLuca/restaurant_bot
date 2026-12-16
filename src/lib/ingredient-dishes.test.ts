import { describe, expect, it } from "vitest";
import { dishesUsingIngredient } from "./ingredient-dishes";

const cats = [
  { id: "p", name: "Pizze" },
  { id: "b", name: "Bruschette" },
  { id: "h", name: "Hamburger" },
];
const g = (id: string) => ({ id });
const items = [
  { id: "1", name: "Zola burger", codice: null, category_id: "h", ingredients: [g("moz")] },
  { id: "2", name: "Pomodoro, mozzarella", codice: "1201", category_id: "p", ingredients: [g("moz")] },
  { id: "3", name: "Classic", codice: null, category_id: "h", ingredients: [g("moz")] },
  { id: "4", name: "Base, crudo", codice: "1210", category_id: "p", ingredients: [g("crudo")] },
  { id: "5", name: "Mozzarella, alici", codice: "1300", category_id: "b", ingredients: [g("moz")] },
  { id: "6", name: "Bufala", codice: "1290", category_id: "p", ingredients: [g("moz")] },
];

describe("dishesUsingIngredient", () => {
  it("groups by category, categories and dishes A→Z", () => {
    const groups = dishesUsingIngredient(items, cats, "moz");
    expect(groups.map((x) => x.category)).toEqual(["Bruschette", "Hamburger", "Pizze"]);
    expect(groups[1].dishes.map((d) => d.title)).toEqual(["Classic", "Zola burger"]);
  });

  it("titles code-named dishes by codice, sorted numerically, toppings as caption", () => {
    const pizze = dishesUsingIngredient(items, cats, "moz").find((x) => x.category === "Pizze")!;
    expect(pizze.dishes).toEqual([
      { id: "2", title: "1201", caption: "Pomodoro, mozzarella" },
      { id: "6", title: "1290", caption: "Bufala" },
    ]);
  });

  it("returns no groups for an unused ingredient", () => {
    expect(dishesUsingIngredient(items, cats, "nope")).toEqual([]);
  });
});
