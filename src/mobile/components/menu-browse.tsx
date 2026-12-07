"use client";

import { CategoryJump } from "@/components/menu/category-jump";
import { MenuList } from "@/components/menu/menu-list";
import { MenuSearchBar } from "@/components/menu/menu-search-bar";
import { useMenuData } from "@/hooks/use-menu-data";
import { useMenuSearch } from "@/hooks/use-menu-search";
import { useT } from "@/lib/i18n/use-translation";
import { useKeyboardInset } from "@/mobile/hooks/use-keyboard-inset";
import { MHeader } from "./m-header";

const NO_COUNTS = new Map<string, number>();
const noop = () => {};

/**
 * The listino to look things up in — "what is in the Sfiziosa?", "how much is
 * the IPA?" — away from any table, so nothing here can add to an order. Same
 * list, search and category jump as order taking, minus the cart.
 */
export function MenuBrowse() {
  const t = useT();
  const { categories, items, loading, error } = useMenuData();
  const {
    query,
    setQuery,
    results,
    categoryCounts,
    jumpOpen,
    setJumpOpen,
    scrollToCategoryId,
    jumpTo,
    onScrolledToCategory,
  } = useMenuSearch(items, categories);
  const keyboardInset = useKeyboardInset();

  return (
    <>
      <div
        className="flex min-h-0 flex-1 flex-col"
        style={keyboardInset ? { paddingBottom: keyboardInset } : undefined}
      >
        <MHeader title={t("m.menuTitle")} />
        {error && (
          <p className="p-4 text-sm text-destructive">{t("m.loadFailed")}</p>
        )}
        {loading ? (
          <p className="p-4 text-muted-foreground">{t("common.loading")}</p>
        ) : (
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
        )}
        <MenuSearchBar
          query={query}
          onQueryChange={setQuery}
          resultCount={results.length}
          onBrowse={() => setJumpOpen(true)}
        />
      </div>
      <CategoryJump
        open={jumpOpen}
        onOpenChange={setJumpOpen}
        categories={categories}
        counts={categoryCounts}
        onPick={jumpTo}
        variant="sheet"
      />
    </>
  );
}
