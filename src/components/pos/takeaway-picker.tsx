"use client";

import { useMemo, useState } from "react";
import { ShoppingBag, Search, Plus } from "lucide-react";
import { Input } from "@/components/ui/input";
import { formatMoney } from "@/lib/constants";
import { findOpenTakeawayByName } from "@/lib/takeaway/api";
import { formatTime } from "@/lib/takeaway/slots";
import type { Order } from "@/lib/database.types";
import { useParkedOrders } from "@/stores/parked-store";
import { useT } from "@/lib/i18n/use-translation";
import { cn } from "@/lib/utils";

interface TakeawayPickerProps {
  openOrders: Order[];
  /** Reusable customer-name labels offered as quick-picks */
  savedLabels?: string[];
  onPickExisting: (order: Order) => void;
  onStartNew: (name: string) => void;
  /** Start a second order for a customer who already has one open */
  onAddToExisting?: (order: Order) => void;
}

export function TakeawayPicker({
  openOrders,
  savedLabels = [],
  onPickExisting,
  onStartNew,
  onAddToExisting,
}: TakeawayPickerProps) {
  const t = useT();
  const { rows: parked } = useParkedOrders();
  const parkedIds = new Set(parked.map((p) => p.order_id));
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return openOrders;
    return openOrders.filter((o) =>
      (o.customer_name ?? "").toLowerCase().includes(q),
    );
  }, [openOrders, query]);

  // Saved labels matching the query (or all when empty), capped for the list.
  const labelMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? savedLabels.filter((l) => l.toLowerCase().includes(q))
      : savedLabels;
    return list.slice(0, 8);
  }, [savedLabels, query]);

  function pick(order: Order) {
    onPickExisting(order);
    setQuery("");
    setOpen(false);
  }

  function pickLabel(name: string) {
    onStartNew(name);
    setQuery("");
    setOpen(false);
  }

  // Typing the name of someone who already has an order open is never a new
  // customer — it is the same one ringing back. Creating a second "Rossi"
  // here would leave two identical rows at the counter with no way to tell
  // which bag is which, so that path offers the follow-up instead.
  const nameClash = findOpenTakeawayByName(query, openOrders);

  function startNew() {
    const name = query.trim();
    if (!name) return;
    if (nameClash && onAddToExisting) {
      addToExisting(nameClash);
      return;
    }
    onStartNew(name);
    setQuery("");
    setOpen(false);
  }

  function addToExisting(order: Order) {
    onAddToExisting?.(order);
    setQuery("");
    setOpen(false);
  }

  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3 top-6 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            startNew();
          }
          if (e.key === "Escape") setOpen(false);
        }}
        placeholder={t("pos.customerNamePlaceholder")}
        className="h-12 pl-10 text-base"
        aria-label={t("pos.searchTakeawayAria")}
      />

      {open && (
        <div className="absolute left-0 right-0 top-full z-20 mt-1 overflow-hidden rounded-lg border bg-popover shadow-md">
          {matches.length > 0 && (
            <ul role="listbox" aria-label={t("pos.openTakeawayOrdersAria")}>
              {matches.map((o) => (
                <li key={o.id} role="option" aria-selected={false}>
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      pick(o);
                    }}
                    className={cn(
                      "flex min-h-12 w-full items-center justify-between gap-3 px-4 py-2 text-left transition-colors hover:bg-accent",
                      parkedIds.has(o.id) &&
                        "border-2 border-dashed border-orange-500 bg-orange-500/5",
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <ShoppingBag className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <span className="min-w-0">
                        <span
                          className={cn(
                            "block truncate font-medium",
                            parkedIds.has(o.id) && "text-orange-600 dark:text-orange-400",
                          )}
                        >
                          {o.customer_name || (
                            <span className="italic text-muted-foreground">
                              {t("takeaway.noName")}
                            </span>
                          )}
                        </span>
                        {parkedIds.has(o.id) && (
                          <span className="block text-xs font-semibold text-orange-600 dark:text-orange-400">
                            {t("parked.waiting")}
                          </span>
                        )}
                        <span className="block text-xs text-muted-foreground">
                          {o.pickup_at === null
                            ? t("pos.openedAt", {
                                time: formatTime(o.opened_at),
                              })
                            : t("takeaway.pickupSet", {
                                time: formatTime(o.pickup_at),
                              })}
                        </span>
                      </span>
                    </span>
                    <span className="shrink-0 text-sm tabular-nums text-muted-foreground">
                      {formatMoney(o.total)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {labelMatches.length > 0 && (
            <div className="flex flex-wrap gap-2 border-t p-3">
              {labelMatches.map((l) => (
                <button
                  key={l}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    pickLabel(l);
                  }}
                  className="flex h-9 items-center rounded-full border px-3 text-sm text-muted-foreground transition-colors hover:bg-accent"
                >
                  {l}
                </button>
              ))}
            </div>
          )}
          {query.trim() ? (
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                startNew();
              }}
              className={cn(
                "flex min-h-12 w-full items-center gap-2 border-t px-4 py-2 text-left font-medium transition-colors hover:bg-accent",
                nameClash && onAddToExisting
                  ? "text-amber-700 dark:text-amber-400"
                  : "text-primary",
              )}
            >
              <Plus className="h-4 w-4" />{" "}
              {nameClash && onAddToExisting
                ? t("takeaway.addToOrder", {
                    number: nameClash.delivery_number ?? "?",
                  })
                : t("pos.newTakeawayFor", { query: query.trim() })}
            </button>
          ) : (
            matches.length === 0 &&
            labelMatches.length === 0 && (
              <p className="px-4 py-3 text-sm text-muted-foreground">
                {t("pos.noTakeawayType")}
              </p>
            )
          )}
        </div>
      )}
    </div>
  );
}
