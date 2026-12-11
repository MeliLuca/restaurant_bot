"use client";

// "Su misura" suggestion for the menu search box: one proposal built from the
// ingredients the waiter typed, or null. Independent of the AI module (the
// similarity threshold falls back to a default when the settings are absent).

import { useDeferredValue, useMemo } from "react";
import { suggestFromQuery } from "@/lib/custom-dish/suggest";
import type { DishData } from "@/lib/custom-dish/propose";
import type { CustomDishProposal } from "@/lib/ai/contracts/order";
import { useAiModule } from "@/stores/ai-store";
import type { MenuItemView } from "@/lib/menu-display";

const DEFAULT_MIN_OVERLAP = 0.5;

/**
 * `matches` = the search hits for the same query, every category. A menu dish
 * in the proposal's own category that already has what was typed comes first
 * — the su misura card shows only when there is none (user request
 * 2026-12-11: "prima le pizze che matchano, se non c'è la custom").
 */
export function useCustomDishSuggestion(
  query: string,
  data: DishData,
  matches?: MenuItemView[],
): CustomDishProposal | null {
  const deferred = useDeferredValue(query);
  const minOverlap = useAiModule().settings?.custom_dish_min_overlap ?? DEFAULT_MIN_OVERLAP;
  const { categories, items, variations } = data;
  // coperto and placeholders are not dishes to build on
  const dishes = useMemo(
    () => items.filter((i) => !i.is_coperto && !i.is_custom),
    [items],
  );
  const dishData = useMemo<DishData>(
    () => ({ categories, items: dishes, variations }),
    [categories, dishes, variations],
  );
  const proposal = useMemo(
    () => suggestFromQuery(deferred, dishData, minOverlap),
    [deferred, dishData, minOverlap],
  );
  if (proposal && matches?.some((i) => i.category_id === proposal.categoryId && !i.is_custom && !i.is_coperto)) {
    return null;
  }
  return proposal;
}
