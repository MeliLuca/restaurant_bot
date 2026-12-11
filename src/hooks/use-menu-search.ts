"use client";

import { useCallback, useDeferredValue, useMemo, useState } from "react";
import type { Category } from "@/lib/database.types";
import type { MenuItemView } from "@/lib/menu-display";
import { buildMenuIndex, exactHits, searchMenu } from "@/lib/menu-search";
import { useTicketStore } from "@/stores/ticket-store";

/**
 * The state every dish-picking screen needs: what was typed, what it matches,
 * and which category to jump to. Shared so the till and the phone cannot drift
 * apart again — they answered "prosciutto" differently for months.
 */
export function useMenuSearch(items: MenuItemView[], categories: Category[]) {
  const [query, setQuery] = useState("");
  // deferred rather than debounced: the field stays responsive while the
  // 1,000-row list re-filters at React's pace
  const deferredQuery = useDeferredValue(query);
  const [jumpOpen, setJumpOpen] = useState(false);
  const [scrollToCategoryId, setScrollToCategoryId] = useState<string | null>(
    null,
  );

  const index = useMemo(
    () => buildMenuIndex(items, categories),
    [items, categories],
  );

  const all = useMemo(
    () => searchMenu(index, deferredQuery),
    [index, deferredQuery],
  );
  // the dishes that ARE what was typed, all categories: only these make the
  // su misura card unnecessary (user request 2026-12-11: "carciofi prosciutto
  // cotto" → the su misura first, then 1202)
  const matches = useMemo(
    () => exactHits(index, deferredQuery),
    [index, deferredQuery],
  );

  // A picked category narrows the list AND the search to that category until
  // its chip's X is pressed (user request 2026-12-11)
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const category = useMemo(
    () => (categoryId ? (categories.find((c) => c.id === categoryId) ?? null) : null),
    [categories, categoryId],
  );
  const results = useMemo(
    () => (category ? all.filter((i) => i.category_id === category.id) : all),
    [all, category],
  );

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      counts.set(item.category_id, (counts.get(item.category_id) ?? 0) + 1);
    }
    return counts;
  }, [items]);

  // stable, so the list's scroll effect does not re-run every render
  const onScrolledToCategory = useCallback(
    () => setScrollToCategoryId(null),
    [],
  );

  // Phone only: the menu lands on its categories, and the dish list opens on
  // the one picked. A query always shows the list (results keep their
  // section headers); clearing it from the landing page goes back there.
  const [listOpen, setListOpen] = useState(false);
  const showCategories = !listOpen && deferredQuery.trim().length === 0;
  const openCategory = useCallback((id: string) => {
    setListOpen(true);
    setCategoryId(id);
  }, []);
  const backToCategories = useCallback(() => {
    setListOpen(false);
    setCategoryId(null);
    setQuery("");
  }, []);
  // the chip's X: back to the whole menu. With a query that means its hits
  // in every category; with none, the phone's landing page.
  const clearCategory = useCallback(() => {
    setCategoryId(null);
    setListOpen(false);
  }, []);

  return {
    query,
    setQuery,
    results,
    matches,
    category,
    clearCategory,
    categoryCounts,
    jumpOpen,
    setJumpOpen,
    scrollToCategoryId,
    /** the till's category picker: filter, like the phone */
    jumpTo: setCategoryId,
    onScrolledToCategory,
    showCategories,
    openCategory,
    backToCategories,
  };
}

/**
 * How many of each dish are on the round being built, keyed by menu_item_id.
 *
 * Summed across lines on purpose: the ticket splits one dish into a line per
 * modifier set, and a waiter asking "how many did I order" wants 3, not
 * "1 here and 2 there". Counts pending lines only, so they clear on send and
 * follow the table you are standing at, both of which the draft stash in the
 * ticket store already does for free.
 */
export function useOrderedCounts(): Map<string, number> {
  const lines = useTicketStore((s) => s.lines);
  return useMemo(() => {
    const counts = new Map<string, number>();
    for (const line of lines) {
      counts.set(
        line.menuItemId,
        (counts.get(line.menuItemId) ?? 0) + line.quantity,
      );
    }
    return counts;
  }, [lines]);
}
