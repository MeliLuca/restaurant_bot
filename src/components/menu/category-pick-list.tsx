"use client";

import { categoryEmoji } from "@/lib/category-icons";
import type { Category } from "@/lib/database.types";
import { cn } from "@/lib/utils";

/**
 * The categories as big tappable cells (emoji and name; the till adds how many
 * dishes).
 * Shared by the till's category-jump dialog and the phone's menu, where it is
 * the landing page itself (user's request, 2026-12-07): a waiter picks the
 * category first, then browses the dishes.
 *
 * Alphabetical, not the listino's sort_order. Order on the paper menu is a
 * course order nobody browsing this list is following: they already know the
 * category they want and are hunting for its name, which is faster to find in
 * the order names are filed in. The menu itself keeps its own order.
 */
export function CategoryPickList({
  categories,
  counts,
  onPick,
  variant,
  className,
}: {
  categories: Category[];
  /** Items per category id; empty categories are left out */
  counts: Map<string, number>;
  onPick: (categoryId: string) => void;
  /** Wide tiles with the count at the till, a 3-column grid on the phone:
   *  every category in reach with little or no scrolling */
  variant: "tiles" | "grid";
  className?: string;
}) {
  const sorted = [...categories].sort((a, b) =>
    a.name.localeCompare(b.name, "it", { sensitivity: "base" }),
  );

  return (
    <ul
      className={cn(
        variant === "tiles"
          ? "grid grid-cols-2 gap-2 sm:grid-cols-3"
          : "grid grid-cols-3 gap-2 p-2",
        className,
      )}
    >
      {sorted.map((c) => {
        const count = counts.get(c.id) ?? 0;
        if (count === 0) return null;
        return (
          <li key={c.id}>
            <button
              type="button"
              onClick={() => onPick(c.id)}
              className={
                variant === "tiles"
                  ? "flex min-h-14 w-full items-center justify-between gap-2 rounded-lg border px-4 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  : "flex h-full min-h-20 w-full flex-col items-center justify-center gap-1 rounded-xl border bg-card px-1.5 py-2 text-center transition-colors active:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              }
            >
              {variant === "tiles" ? (
                <>
                  <span className="flex min-w-0 items-center gap-3">
                    <span aria-hidden className="shrink-0 text-3xl leading-none">
                      {categoryEmoji(c.name)}
                    </span>
                    <span className="min-w-0 truncate text-base font-medium">
                      {c.name}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm tabular-nums text-muted-foreground">
                    {count}
                  </span>
                </>
              ) : (
                <>
                  <span aria-hidden className="text-3xl leading-none">
                    {categoryEmoji(c.name)}
                  </span>
                  <span className="line-clamp-2 text-sm font-medium leading-tight">
                    {c.name}
                  </span>
                </>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
