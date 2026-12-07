"use client";

// "Su misura" suggestion for the menu search box: one proposal built from the
// ingredients the waiter typed, or null. Independent of the AI module (the
// similarity threshold falls back to a default when the settings are absent).

import { useDeferredValue, useMemo } from "react";
import { suggestFromQuery } from "@/lib/custom-dish/suggest";
import type { DishData } from "@/lib/custom-dish/propose";
import type { CustomDishProposal } from "@/lib/ai/contracts/order";
import { useAiModule } from "@/stores/ai-store";

const DEFAULT_MIN_OVERLAP = 0.5;

export function useCustomDishSuggestion(
  query: string,
  data: DishData,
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
  return useMemo(
    () => suggestFromQuery(deferred, dishData, minOverlap),
    [deferred, dishData, minOverlap],
  );
}
