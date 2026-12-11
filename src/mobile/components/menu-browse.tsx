"use client";

import { useEffect } from "react";
import { CategoryPickList } from "@/components/menu/category-pick-list";
import { CategoryFilterChip } from "@/components/menu/category-filter-chip";
import { MenuList } from "@/components/menu/menu-list";
import { MenuSearchBar } from "@/components/menu/menu-search-bar";
import { useMenuData } from "@/hooks/use-menu-data";
import { useMenuSearch } from "@/hooks/use-menu-search";
import { useT } from "@/lib/i18n/use-translation";
import { useKeyboardInset } from "@/mobile/hooks/use-keyboard-inset";
import { MHeader } from "./m-header";
import { MENU_HOME_EVENT } from "./m-tab-bar";

const NO_COUNTS = new Map<string, number>();
const noop = () => {};

/**
 * The listino to look things up in — "what is in the Sfiziosa?", "how much is
 * the IPA?" — away from any table, so nothing here can add to an order. Same
 * categories landing page, list and search as order taking, minus the cart.
 */
export function MenuBrowse() {
  const t = useT();
  const { categories, items, loading, error } = useMenuData();
  const {
    query,
    setQuery,
    results,
    category,
    clearCategory,
    categoryCounts,
    scrollToCategoryId,
    onScrolledToCategory,
    showCategories,
    openCategory,
    backToCategories,
  } = useMenuSearch(items, categories);
  const keyboardInset = useKeyboardInset();

  useEffect(() => {
    window.addEventListener(MENU_HOME_EVENT, backToCategories);
    return () => window.removeEventListener(MENU_HOME_EVENT, backToCategories);
  }, [backToCategories]);

  return (
    <>
      <div
        className="flex min-h-0 flex-1 flex-col"
        style={keyboardInset ? { paddingBottom: keyboardInset } : undefined}
      >
        <MHeader
          title={t("m.menuTitle")}
          onBack={showCategories ? undefined : backToCategories}
          backLabel={t("m.backToCategories")}
        />
        {error && (
          <p className="p-4 text-sm text-destructive">{t("m.loadFailed")}</p>
        )}
        {loading ? (
          <p className="p-4 text-muted-foreground">{t("common.loading")}</p>
        ) : showCategories ? (
          <div className="min-h-0 flex-1 overflow-y-auto">
            <CategoryPickList
              categories={categories}
              counts={categoryCounts}
              onPick={openCategory}
              variant="rows"
            />
          </div>
        ) : (
          <>
          {category && (
            <CategoryFilterChip
              name={category.name}
              onClear={clearCategory}
              className="border-b"
            />
          )}
          <MenuList
            categories={categories}
            items={results}
            counts={NO_COUNTS}
            query={query}
            variant="rows"
            onAdd={noop}
            scrollToCategoryId={scrollToCategoryId}
            onScrolledToCategory={onScrolledToCategory}
          />
          </>
        )}
        <MenuSearchBar
          query={query}
          onQueryChange={setQuery}
          resultCount={results.length}
        />
      </div>
    </>
  );
}
