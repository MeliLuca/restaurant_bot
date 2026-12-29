"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { useT } from "@/lib/i18n/use-translation";
import { normalize } from "@/lib/menu-search";
import { cn } from "@/lib/utils";

type Option = { id: string; name: string };

/**
 * Category chooser for the menu item dialog: alphabetical, with a search box.
 * Radix Select can't host a text input (its typeahead eats the keys), so this
 * is a small hand-rolled popover that stays inside the dialog.
 */
export function CategoryPicker({
  categories,
  value,
  onChange,
}: {
  categories: Option[];
  value: string;
  onChange: (id: string) => void;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const sorted = useMemo(
    () =>
      [...categories].sort((a, b) =>
        a.name.localeCompare(b.name, "it", { sensitivity: "base" }),
      ),
    [categories],
  );
  const filtered = useMemo(() => {
    const q = normalize(query.trim());
    return q ? sorted.filter((c) => normalize(c.name).includes(q)) : sorted;
  }, [sorted, query]);

  const selected = categories.find((c) => c.id === value);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    const i = sorted.findIndex((c) => c.id === value);
    setActive(i < 0 ? 0 : i);
    searchRef.current?.focus();
    function onDown(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    // Radix Dialog listens for Escape on document (capture phase); catch it
    // on window first so Escape closes only the picker, not the dialog.
    function onEsc(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      e.preventDefault();
      setOpen(false);
    }
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onEsc, true);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onEsc, true);
    };
  }, [open, sorted, value]);

  // The dialog's fields scroll: bring the whole list into view when it opens
  useEffect(() => {
    if (open) popoverRef.current?.scrollIntoView({ block: "nearest" });
  }, [open]);

  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>(`[data-index="${active}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  function pick(id: string) {
    onChange(id);
    setOpen(false);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, filtered.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const c = filtered[active];
      if (c) pick(c.id);
    }
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t("menu.category")}
        onClick={() => setOpen((o) => !o)}
        className="flex h-12 w-full items-center justify-between rounded-md border border-input bg-transparent px-3 text-left text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
      >
        <span className={cn("line-clamp-1", !selected && "text-muted-foreground")}>
          {selected?.name ?? t("menu.pickCategory")}
        </span>
        <ChevronDown className="h-4 w-4 opacity-50" />
      </button>

      {open && (
        <div
          ref={popoverRef}
          className="absolute left-0 right-0 z-50 mt-1 rounded-md border bg-popover text-popover-foreground shadow-md"
        >
          <div className="flex items-center gap-2 border-b px-3">
            <Search className="h-4 w-4 shrink-0 opacity-50" />
            <input
              ref={searchRef}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              onKeyDown={onKeyDown}
              placeholder={t("menu.searchCategory")}
              aria-label={t("menu.searchCategory")}
              className="h-11 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
          </div>
          <ul ref={listRef} role="listbox" className="max-h-64 overflow-y-auto p-1">
            {filtered.length === 0 ? (
              <li className="px-3 py-3 text-sm text-muted-foreground">
                {t("menu.noCategoryMatch")}
              </li>
            ) : (
              filtered.map((c, i) => (
                <li
                  key={c.id}
                  role="option"
                  aria-selected={c.id === value}
                  data-index={i}
                  onPointerEnter={() => setActive(i)}
                  onClick={() => pick(c.id)}
                  className={cn(
                    "flex h-11 cursor-pointer items-center justify-between rounded-sm px-3 text-sm",
                    i === active && "bg-accent text-accent-foreground",
                  )}
                >
                  {c.name}
                  {c.id === value && <Check className="h-4 w-4" />}
                </li>
              ))
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
