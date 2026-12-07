"use client";

import { categoryEmoji } from "@/lib/category-icons";
import type { Category } from "@/lib/database.types";
import { cn } from "@/lib/utils";

/**
 * The categories as a list of big tappable rows (emoji, name, how many dishes).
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
  /** Bordered tiles at the till, full-width rows on the phone */
  variant: "tiles" | "rows";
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
          : "divide-y",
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
                  : "flex min-h-16 w-full items-center justify-between gap-2 px-4 text-left active:bg-accent"
              }
            >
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
            </button>
          </li>
        );
      })}
    </ul>
  );
}
