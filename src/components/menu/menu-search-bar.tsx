"use client";

import { useRef } from "react";
import { LayoutList, Search, X } from "lucide-react";
import { useT } from "@/lib/i18n/use-translation";
import { cn } from "@/lib/utils";

/**
 * Search, pinned to the bottom edge.
 *
 * It sat at the top until the listino got real, which put it at the far end of
 * a reach on a phone and at the far end of the screen from the ticket at the
 * till. At the bottom it is under the thumb, the way iOS moved its own search
 * fields — and because results now filter the list above rather than dropping
 * down over it, nothing has to open upward.
 */

interface MenuSearchBarProps {
  query: string;
  onQueryChange: (query: string) => void;
  /** Shown while a query is active, so a wide match reads as a number */
  resultCount: number;
  /** Opens the category jump; hidden while searching, where it has no job.
   * Absent on the phone, where the categories are the menu's own landing
   * page and a second way to reach them is just chrome. */
  onBrowse?: () => void;
  /** The phone's look: waiters could not make out the plain field at the
   * bottom of the screen (2026-12-23). A taller pill with a dark outline and
   * a solid search disc, on a bar lifted off the list by a shadow. */
  prominent?: boolean;
  className?: string;
}

export function MenuSearchBar({
  query,
  onQueryChange,
  resultCount,
  onBrowse,
  prominent = false,
  className,
}: MenuSearchBarProps) {
  const t = useT();
  const inputRef = useRef<HTMLInputElement>(null);
  const searching = query.trim().length > 0;

  return (
    <div
      className={cn(
        "shrink-0 border-t bg-card",
        prominent &&
          "relative z-10 shadow-[0_-6px_20px_-6px_rgb(0_0_0/0.18)]",
        className,
      )}
    >
      {searching && (
        <p className="px-4 pt-2 text-xs tabular-nums text-muted-foreground">
          {t("pos.resultsCount", { count: resultCount })}
        </p>
      )}
      <div
        className={cn("flex items-center gap-2", prominent ? "p-3" : "p-2")}
      >
        <div className="relative min-w-0 flex-1">
          {prominent ? (
            <span
              aria-hidden
              className="pointer-events-none absolute left-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-primary text-primary-foreground"
            >
              <Search className="h-5 w-5" strokeWidth={2.5} />
            </span>
          ) : (
            <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
          )}
          {/* a raw input, because text-base is what stops iOS zooming the
              whole page when the field takes focus */}
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") onQueryChange("");
            }}
            placeholder={t("pos.searchMenuPlaceholder")}
            aria-label={t("pos.searchMenuAria")}
            className={cn(
              "w-full bg-background text-base outline-none",
              prominent
                ? "h-14 rounded-full border-2 border-muted-foreground pl-14 pr-14 font-medium transition-shadow placeholder:font-normal placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-ring"
                : "h-12 rounded-lg border pl-10 pr-12 focus:ring-2 focus:ring-ring",
            )}
          />
          {searching && (
            <button
              type="button"
              aria-label={t("pos.clearSearch")}
              onClick={() => {
                onQueryChange("");
                inputRef.current?.focus();
              }}
              className={cn(
                "absolute top-1/2 flex -translate-y-1/2 items-center justify-center",
                prominent
                  ? "right-1.5 h-11 w-11 rounded-full text-foreground active:bg-accent"
                  : "right-1 h-10 w-10 text-muted-foreground",
              )}
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        {!searching && onBrowse && (
          <button
            type="button"
            onClick={onBrowse}
            aria-label={t("pos.jumpToCategory")}
            className="flex h-12 shrink-0 items-center gap-2 rounded-lg border px-3 text-base font-medium transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring min-[420px]:px-4"
          >
            <LayoutList className="h-5 w-5" />
            {/* the label costs a phone more input width than it is worth; the
                aria-label carries it for anyone who needs it */}
            <span className="hidden min-[420px]:inline">
              {t("pos.browseMenu")}
            </span>
          </button>
        )}
      </div>
    </div>
  );
}
