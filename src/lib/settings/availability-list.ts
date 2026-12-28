/** Impostazioni → Disponibilità: what each ingredient touches. */

type Stocked = { id: string; name: string; is_available: boolean };
type Dish = { is_available: boolean; ingredients: Stocked[] };

/** Dishes using each ingredient, in one pass: the menu has thousands */
export function dishCounts(dishes: Dish[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const d of dishes)
    for (const g of d.ingredients) counts.set(g.id, (counts.get(g.id) ?? 0) + 1);
  return counts;
}

/** `manual`: taken off by hand, can be restored. `blocked`: on the menu but
 *  hidden while an ingredient is out, with the names of those missing. */
export function unavailableDishes<T extends Dish>(
  dishes: T[],
): { manual: T[]; blocked: { dish: T; missing: string[] }[] } {
  const manual: T[] = [];
  const blocked: { dish: T; missing: string[] }[] = [];
  for (const dish of dishes) {
    if (!dish.is_available) {
      manual.push(dish);
      continue;
    }
    const missing = dish.ingredients.filter((g) => !g.is_available).map((g) => g.name);
    if (missing.length > 0) blocked.push({ dish, missing });
  }
  return { manual, blocked };
}
