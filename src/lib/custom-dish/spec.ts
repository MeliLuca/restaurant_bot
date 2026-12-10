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
