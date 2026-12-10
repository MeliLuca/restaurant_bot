// "Su misura" request snapshot, stored on the order line
// (order_items.custom_spec) so the analytics can count which off-menu
// combinations are asked for. Frozen when the line is added: later edits of
// the line (notes, variations, price) and later menu changes never touch it.
// Ids and names only — never a copy of the menu.

import type { CustomDishProposal } from "@/lib/ai/contracts/order";

export type CustomSpecOrigin = "search" | "ai";

export interface CustomSpec {
  v: 1;
  /** search = the menu-search card, ai = the Assistente AI dialog */
  origin: CustomSpecOrigin;
  /** how the line went out: base dish + variations, or "Fuori menù" */
  mode: "variation" | "custom";
  categoryId: string;
  categoryName: string;
  /** what the waiter typed */
  sourceText: string;
  /** asked ingredients; id null = not in the pantry; implied = pizza base */
  ingredients: { id: string | null; name: string; implied: boolean }[];
  /** the menu dish the price was built on */
  base: { menuItemId: string; name: string; price: number };
  /** variations relative to the base (kept in both modes: a Fuori menù
   * line has no order_item_modifiers) */
  added: { id: string; name: string }[];
  removed: { id: string; name: string }[];
  /** ingredient similarity with the base, 0..1 */
  overlap: number;
  /** the suggester's price per unit — reference only; revenue is unit_price */
  proposedPrice: number;
  /** set only on the shares of a line divided into fractions: how many dishes
   * one unit of this row stands for (a 2× line divided by 2 → 1 per share).
   * fraction_of alone can't tell, since it is per row, not per dish. */
  dishesPerUnit?: number;
}

export function buildCustomSpec(
  p: CustomDishProposal,
  mode: "variation" | "custom",
  origin: CustomSpecOrigin,
): CustomSpec {
  const pick = (removal: boolean) =>
    p.modifiers
      .filter((m) => m.isRemoval === removal)
      .map((m) => ({ id: m.ingredientId, name: m.name }));
  return {
    v: 1,
    origin,
    mode,
    categoryId: p.categoryId,
    categoryName: p.categoryName,
    sourceText: p.sourceText,
    ingredients: p.ingredients.map((i) => ({
      id: i.ingredientId,
      name: i.name,
      implied: i.implied,
    })),
    base: { menuItemId: p.base.menuItemId, name: p.base.name, price: p.base.price },
    added: pick(false),
    removed: pick(true),
    overlap: p.overlap,
    proposedPrice: p.price,
  };
}

/** How many dishes an order row holding this snapshot stands for */
export function dishesOf(
  spec: CustomSpec,
  quantity: number,
  fractionOf: number | null,
): number {
  return quantity * (spec.dishesPerUnit ?? 1 / (fractionOf ?? 1));
}

/** The snapshot for each of `parts` one-unit shares of a row being divided
 * (splitItemIntoFractions): the request stays as it was, only the dishes
 * each share stands for are recorded. */
export function splitShare(
  spec: CustomSpec,
  quantity: number,
  fractionOf: number | null,
  parts: number,
): CustomSpec {
  return { ...spec, dishesPerUnit: dishesOf(spec, quantity, fractionOf) / parts };
}
