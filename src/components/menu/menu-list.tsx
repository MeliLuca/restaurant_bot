"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { formatMoney } from "@/lib/constants";
import { useT, type TFn } from "@/lib/i18n/use-translation";
import { cn } from "@/lib/utils";
import type { Category } from "@/lib/database.types";
import { menuLabel, menuLabelText, type MenuItemView } from "@/lib/menu-display";
import { groupByCategory } from "@/lib/menu-search";
import { useLongPress } from "@/hooks/use-long-press";

/**
 * The menu, as one continuous scroll with sticky category headers — the shape
 * every delivery app's restaurant page settled on, and the reason this replaced
 * both the till's wrapping tab strip and the phone's chip rail. With 18
 * categories those cost most of a phone screen before a single dish was
 * visible; here the food starts at the top and the category is a header you
 * scroll past, or jump to from the search bar.
 *
 * Searching narrows this same list rather than opening a dropdown, so results
 * keep their section headers: "prosciutto" reads as hits under Piadine, Panini
 * and Pizze, which is the answer to "where do I find it", not just "what".
 */

/** Rough section heights for content-visibility; the browser corrects them. */
const ROW_HEIGHT = 68;
const CARD_HEIGHT = 112;
const HEADER_HEIGHT = 48;
/** Mid-breakpoint guess: the grid is 2/3/4 columns depending on width. */
const GRID_COLUMNS_ESTIMATE = 3;
/** How long a category jump keeps re-aiming at its header. The sections it
 * scrolls past get their real height whenever the browser gets round to
 * rendering them, which in a production build can be after several quiet
 * frames — so this is a time window, not a frame count. */
const SETTLE_MS = 1000;
/** …and at least this many frames, for a throttled tab (backgrounded, battery
 * saver) where a second can be a single frame. */
const SETTLE_MIN_FRAMES = 20;

export type MenuListVariant = "grid" | "rows";

interface MenuListProps {
  categories: Category[];
  /** Already filtered by the query — this component only groups and renders */
  items: MenuItemView[];
  /** Pending ordered quantity per menu_item_id; drives the tint and the badge */
  counts: Map<string, number>;
  /** Raw query, for the empty state only */
  query: string;
  variant: MenuListVariant;
  onAdd: (item: MenuItemView) => void;
  /** Rows variant: a "−" beside a dish already on the round takes one off,
   * so a waiter can undo a tap without opening the review sheet. Absent = no
   * stepper (the read-only menu, the till's grid). */
  onRemove?: (item: MenuItemView) => void;
  /** Hold on a dish (phone): open it for variations/notes before adding.
   * Absent = no long press at all, a tap is the only gesture (desktop). */
  onLongPress?: (item: MenuItemView) => void;
  /** Category to bring to the top; the caller clears it once handled */
  scrollToCategoryId?: string | null;
  onScrolledToCategory?: () => void;
  className?: string;
  /** Grid variant only: replaces the default column classes, for a list that
   * sits in a narrower column than the viewport suggests */
  gridColsClassName?: string;
}

export function MenuList({
  categories,
  items,
  counts,
  query,
  variant,
  onAdd,
  onRemove,
  onLongPress,
  scrollToCategoryId,
  onScrolledToCategory,
  className,
  gridColsClassName,
}: MenuListProps) {
  const t = useT();
  const scrollRef = useRef<HTMLDivElement>(null);
  const sectionRefs = useRef(new Map<string, HTMLElement>());

  const categoryName = useMemo(
    () => new Map(categories.map((c) => [c.id, c.name])),
    [categories],
  );

  // Categories keep the listino's order; the dishes inside each one are
  // alphabetical by what the row shows (user's request, 2026-12-07) — so a
  // pizza sorts by its number, not by the topping list under it.
  const searching = query.trim().length > 0;
  const sections = useMemo(() => {
    // a search keeps the ranked order searchMenu gave (exact hit first, then
    // A→Z); only the browsed menu is re-sorted here
    if (searching) return groupByCategory(items, categories, true);
    const collator = new Intl.Collator("it", {
      sensitivity: "base",
      numeric: true,
    });
    return groupByCategory(items, categories).map((section) => {
      const name = section.category.name;
      const keyed = section.items.map((item) => ({
        item,
        key: menuLabel(item, name).title,
      }));
      keyed.sort((a, b) => collator.compare(a.key, b.key));
      return { ...section, items: keyed.map((k) => k.item) };
    });
  }, [items, categories, searching]);

  // Rows are memoised, so the add handler has to keep a stable identity or
  // every tap would re-render all 1,000 of them.
  const onAddRef = useRef(onAdd);
  onAddRef.current = onAdd;
  const onLongPressRef = useRef(onLongPress);
  onLongPressRef.current = onLongPress;
  const hasLongPress = !!onLongPress;
  const handleLongPress = useCallback((item: MenuItemView) => {
    onLongPressRef.current?.(item);
  }, []);
  const onRemoveRef = useRef(onRemove);
  onRemoveRef.current = onRemove;
  const hasRemove = !!onRemove;
  const lastAdded = useRef<{ id: string; title: string } | null>(null);
  const handleAdd = useCallback((item: MenuItemView, title: string) => {
    lastAdded.current = { id: item.id, title };
    onAddRef.current(item);
  }, []);
  const handleRemove = useCallback((item: MenuItemView, title: string) => {
    lastAdded.current = { id: item.id, title };
    onRemoveRef.current?.(item);
  }, []);

  // Announced once, in one live region — never per row. Keyed off the counts
  // actually changing, so a rejected add (no table selected) stays silent.
  const [announcement, setAnnouncement] = useState("");
  useEffect(() => {
    const last = lastAdded.current;
    if (!last) return;
    const n = counts.get(last.id) ?? 0;
    // 0 is announced too: it is what a "−" down to nothing sounds like
    setAnnouncement(`${last.title} · ${t("pos.orderedCount", { count: n })}`);
  }, [counts, t]);

  // The running jump's stop. Held in a ref, not returned as the effect's
  // cleanup: the effect clears scrollToCategoryId itself, and the re-run that
  // causes would otherwise cancel the jump one frame after it started.
  const stopJump = useRef<(() => void) | null>(null);
  useEffect(() => () => stopJump.current?.(), []);

  useEffect(() => {
    if (!scrollToCategoryId) return;
    stopJump.current?.();
    const section = sectionRefs.current.get(scrollToCategoryId);
    const container = scrollRef.current;
    onScrolledToCategory?.();
    if (!section || !container) return;

    // Sections are laid out from an estimate until they actually render, so
    // scrolling past them changes their height and moves the target out from
    // under us. Re-aim each frame until it stops moving — landing a category
    // header anywhere but the top is the one thing this button must not do.
    let frame = 0;
    let frames = 0;
    let done = false;
    const deadline = performance.now() + SETTLE_MS;
    // the moment the waiter touches or scrolls the list it is theirs again
    const userEvents = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
    const stop = () => {
      done = true;
      cancelAnimationFrame(frame);
      for (const e of userEvents) container.removeEventListener(e, stop);
    };
    stopJump.current = stop;
    const settle = () => {
      if (done) return;
      if (frames++ >= SETTLE_MIN_FRAMES && performance.now() > deadline) {
        stop();
        return;
      }
      const top = section.offsetTop;
      if (Math.abs(container.scrollTop - top) >= 1) container.scrollTop = top;
      frame = requestAnimationFrame(settle);
    };
    for (const e of userEvents) {
      container.addEventListener(e, stop, { passive: true });
    }
    container.scrollTop = section.offsetTop;
    frame = requestAnimationFrame(settle);
  }, [scrollToCategoryId, onScrolledToCategory]);

  return (
    <div
      ref={scrollRef}
      className={cn("relative min-h-0 flex-1 overflow-y-auto", className)}
    >
      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>

      {sections.length === 0 && (
        <p className="p-6 text-muted-foreground">
          {query.trim()
            ? t("pos.noItemsMatch", { query: query.trim() })
            : t("pos.noCategories")}
        </p>
      )}

      {sections.map((section) => (
        <section
          key={section.category.id}
          ref={(el) => {
            if (el) sectionRefs.current.set(section.category.id, el);
            else sectionRefs.current.delete(section.category.id);
          }}
          style={{
            contentVisibility: "auto",
            containIntrinsicSize: `auto ${estimateHeight(section.items.length, variant)}px`,
          }}
        >
          {/* text-lg: two points over the dishes' text-base, so the
              category reads as a heading, not as another dish */}
          <h2 className="sticky top-0 z-10 flex items-baseline justify-between gap-3 border-b bg-background px-4 py-2 text-lg font-semibold">
            <span className="truncate">{section.category.name}</span>
            <span className="shrink-0 text-xs font-normal tabular-nums text-muted-foreground">
              {t("pos.categoryCount", { count: section.items.length })}
            </span>
          </h2>

          <ul
            className={cn(
              variant === "grid"
                ? cn(
                    "grid gap-3 p-4",
                    gridColsClassName ??
                      "grid-cols-2 md:grid-cols-3 2xl:grid-cols-4",
                  )
                : "divide-y",
            )}
          >
            {section.items.map((item) => (
              <MenuRow
                key={item.id}
                item={item}
                categoryName={categoryName.get(item.category_id) ?? ""}
                count={counts.get(item.id) ?? 0}
                variant={variant}
                onAdd={handleAdd}
                onRemove={hasRemove && !item.is_coperto ? handleRemove : undefined}
                onLongPress={hasLongPress ? handleLongPress : undefined}
                t={t}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function estimateHeight(count: number, variant: MenuListVariant): number {
  const body =
    variant === "grid"
      ? Math.ceil(count / GRID_COLUMNS_ESTIMATE) * CARD_HEIGHT
      : count * ROW_HEIGHT;
  return body + HEADER_HEIGHT;
}

interface MenuRowProps {
  item: MenuItemView;
  categoryName: string;
  count: number;
  variant: MenuListVariant;
  onAdd: (item: MenuItemView, title: string) => void;
  onRemove?: (item: MenuItemView, title: string) => void;
  onLongPress?: (item: MenuItemView) => void;
  t: TFn;
}

/**
 * One tappable dish. Memoised on primitives so adding an item re-renders that
 * row alone — the sections keep their DOM under content-visibility, so without
 * this every tap would reconcile the whole listino.
 */
const MenuRow = memo(function MenuRow({
  item,
  categoryName,
  count,
  variant,
  onAdd,
  onRemove,
  onLongPress,
  t,
}: MenuRowProps) {
  const label = menuLabel(item, categoryName);
  const ordered = count > 0;
  const ariaLabel = ordered
    ? `${menuLabelText(label)} · ${t("pos.orderedCount", { count })}`
    : menuLabelText(label);
  const { pressing, handlers } = useLongPress(
    () => onAdd(item, label.title),
    onLongPress ? () => onLongPress(item) : undefined,
  );
  // the fill that grows while a finger is held; it starts a beat late so a
  // plain tap or the start of a scroll never flashes it
  const pressFill = pressing && (
    <span
      aria-hidden
      className="pointer-events-none absolute inset-0 origin-left bg-primary/15 animate-long-press-fill"
    />
  );
  const longPressClass =
    onLongPress && "relative select-none [-webkit-touch-callout:none]";

  if (variant === "grid") {
    return (
      <li>
        <button
          type="button"
          {...handlers}
          aria-label={ariaLabel}
          className={cn(
            longPressClass,
            "relative flex min-h-24 w-full flex-col items-start justify-between gap-2 rounded-xl border bg-card p-4 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.98]",
            ordered && "border-primary/40 bg-muted pr-10",
          )}
        >
          {pressFill}
          {ordered && <OrderedBadge count={count} className="absolute right-2 top-2" />}
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="font-medium leading-tight">{label.title}</span>
            {label.ingredients && (
              <span className="text-xs leading-snug text-muted-foreground line-clamp-3">
                {label.ingredients}
              </span>
            )}
          </span>
          <span className="text-sm text-muted-foreground">
            {formatMoney(item.price)}
          </span>
        </button>
      </li>
    );
  }

  // The stepper takes the badge's job once a dish is on the round: the number
  // on the left, between the "−" and "+" that change it.
  const stepper = ordered && onRemove;

  return (
    <li className={cn("flex items-stretch", ordered && "bg-muted")}>
      {stepper && (
        <div className="flex shrink-0 items-center gap-0.5 pl-2">
          <button
            type="button"
            onClick={() => onRemove(item, label.title)}
            aria-label={t("m.decreaseItem", { name: label.title })}
            className="flex h-11 w-10 items-center justify-center rounded-lg border bg-background text-foreground active:bg-accent"
          >
            <Minus className="h-5 w-5" />
          </button>
          <span
            key={count}
            aria-hidden
            className="min-w-7 text-center text-base font-semibold tabular-nums animate-in zoom-in-50 duration-150"
          >
            {count}
          </span>
          <button
            type="button"
            onClick={() => onAdd(item, label.title)}
            aria-label={t("m.increaseItem", { name: label.title })}
            className="flex h-11 w-10 items-center justify-center rounded-lg border bg-background text-foreground active:bg-accent"
          >
            <Plus className="h-5 w-5" />
          </button>
        </div>
      )}
      <button
        type="button"
        {...handlers}
        aria-label={ariaLabel}
        className={cn(
          longPressClass,
          "flex min-h-14 min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left transition-colors active:bg-accent",
          stepper && "pl-3",
        )}
      >
        {pressFill}
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-base leading-snug">{label.title}</span>
          {label.ingredients && (
            <span className="text-sm leading-snug text-muted-foreground">
              {label.ingredients}
            </span>
          )}
        </span>
        {ordered && !stepper && <OrderedBadge count={count} />}
        <span className="shrink-0 text-base font-semibold tabular-nums">
          {formatMoney(item.price)}
        </span>
      </button>
    </li>
  );
});

/**
 * How many are on the round. Re-keyed on the number so it replays its pulse on
 * every add — 2 → 3 is otherwise indistinguishable from a tap that missed.
 */
function OrderedBadge({
  count,
  className,
}: {
  count: number;
  className?: string;
}) {
  return (
    <span
      key={count}
      aria-hidden
      className={cn(
        "flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-semibold tabular-nums text-primary-foreground animate-in zoom-in-50 duration-150",
        className,
      )}
    >
      {count}
    </span>
  );
}
