import type { Category } from "@/lib/database.types";
import type { MenuItemView } from "@/lib/menu-display";
import type { DishData } from "./propose";

export const cat = (id: string, name: string) => ({ id, name }) as unknown as Category;
export const ing = (id: string, name: string, price: number) => ({ id, name, price });

export const pomodoro = ing("pomodoro", "Pomodoro", 0);
export const mozzarella = ing("mozzarella", "Mozzarella", 0);
export const burrata = ing("burrata", "Burrata", 3);
export const crudo = ing("crudo", "Prosciutto crudo", 2.5);
export const pistacchio = ing("pistacchio", "Granella di pistacchio", 1.5);
export const salame = ing("salame", "Salame", 2);

export const item = (id: string, cat_id: string, name: string, price: number) =>
  ({ id, category_id: cat_id, name, codice: null, price, ingredients: [] }) as unknown as MenuItemView;

export function data(
  items: MenuItemView[],
  byItem: Record<string, ReturnType<typeof ing>[]>,
  itemIngredients?: Record<string, ReturnType<typeof ing>[]>,
): DishData {
  return {
    ...(itemIngredients ? { itemIngredients } : {}),
    categories: [cat("c-pizze", "Pizze"), cat("c-piadine", "Piadine")],
    items,
    variations: {
      pantry: [burrata, crudo, pistacchio, salame, pomodoro, mozzarella],
      byItem,
      quickNotes: [],
      noteCategories: {},
      categoryByItem: {},
    },
  };
}

export const base = [pomodoro, mozzarella];
