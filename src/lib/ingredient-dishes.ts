import { menuLabel } from "@/lib/menu-display";

/**
 * Which dishes use an ingredient, for the Settings side panel: grouped by
 * category, categories and dishes A→Z. Code-named dishes (pizze, bruschette)
 * are titled by codice — what the staff actually call them — so they sort
 * numerically, with the topping list as caption.
 *
 * Pure and React-free.
 */

export interface IngredientDish {
  id: string;
  title: string;
  caption: string | null;
}

export interface IngredientDishGroup {
  category: string;
  dishes: IngredientDish[];
}

const byText = (a: string, b: string) =>
  a.localeCompare(b, "it", { sensitivity: "base", numeric: true });

export function dishesUsingIngredient(
  items: {
    id: string;
    name: string;
    codice?: string | null;
    category_id: string;
    ingredients: { id: string }[];
  }[],
  categories: { id: string; name: string }[],
  ingredientId: string,
): IngredientDishGroup[] {
  const catName = new Map(categories.map((c) => [c.id, c.name]));
  const groups = new Map<string, IngredientDish[]>();
  for (const item of items) {
    if (!item.ingredients.some((g) => g.id === ingredientId)) continue;
    const category = catName.get(item.category_id) ?? "—";
    // the toppings caption only matters when the title is a bare codice
    const label = menuLabel({ name: item.name, codice: item.codice }, category);
    const dish = { id: item.id, title: label.title, caption: label.ingredients };
    groups.set(category, [...(groups.get(category) ?? []), dish]);
  }
  return Array.from(groups.entries())
    .sort(([a], [b]) => byText(a, b))
    .map(([category, dishes]) => ({
      category,
      dishes: dishes.sort((a, b) => byText(a.title, b.title)),
    }));
}
