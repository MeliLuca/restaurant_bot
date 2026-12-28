"use client";

import { useEffect, useRef } from "react";
import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useT } from "@/lib/i18n/use-translation";

/**
 * Search box for a long list, with how many rows are in view. Filters go in
 * `children`, on the same line. Pair it with `filterByText`.
 */
export function ListSearch({
  value,
  onChange,
  placeholder,
  shown,
  total,
  autoFocus,
  children,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  /** null: nothing is listed yet, so no count either */
  shown: number | null;
  total: number;
  autoFocus?: boolean;
  children?: React.ReactNode;
}) {
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  const change = useRef(onChange);
  useEffect(() => {
    change.current = onChange;
  });

  // The first Esc empties the box, only the next one may close the panel around
  // it. On window and in the capture phase because Radix listens the same way
  // on document: a plain onKeyDown would run after the panel has closed.
  const filled = value !== "";
  useEffect(() => {
    if (!filled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || document.activeElement !== input.current) return;
      e.preventDefault();
      e.stopPropagation();
      change.current("");
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [filled]);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative min-w-48 flex-1">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          ref={input}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            // the list is already filtered: inside a panel Enter would save it
            if (e.key === "Enter") e.preventDefault();
          }}
          placeholder={placeholder}
          aria-label={placeholder}
          autoComplete="off"
          autoFocus={autoFocus}
          className="h-11 pl-9 pr-11"
        />
        {filled && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="absolute right-0 top-0 h-11 w-11 text-muted-foreground"
            aria-label={t("settingsUi.clearSearch")}
            onClick={() => {
              onChange("");
              input.current?.focus();
            }}
          >
            <X className="h-4 w-4" />
          </Button>
        )}
      </div>
      {children}
      <span
        aria-live="polite"
        className="whitespace-nowrap text-sm tabular-nums text-muted-foreground"
      >
        {shown !== null && t("settingsUi.shownOfTotal", { shown, total })}
      </span>
    </div>
  );
}
