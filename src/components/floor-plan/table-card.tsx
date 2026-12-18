"use client";

import { Link2, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import type { RestaurantTable } from "@/lib/database.types";
import { useT } from "@/lib/i18n/use-translation";
import { STATUS_CONFIG, displayStatus } from "@/lib/floor/status";
import { ParkedBadge } from "@/components/parked/parked-badge";
import { PaidOnlineBadge } from "@/lib/qr-ordering/badges";

/** Gestione Sala Smart: the party booked on a table ("20:30 Rossi") */
export interface TableCardBooking {
  text: string;
  title: string;
  late: boolean;
}

interface TableCardProps {
  table: RestaurantTable;
  /** Labels of this table's open orders: split names, null = whole table */
  splits: (string | null)[];
  /** Names of linked tables/splits (empty = not linked) */
  linkedTo?: string[];
  onSelect: (table: RestaurantTable) => void;
  booking?: TableCardBooking;
  /** Guests have (partly) paid this table's check online */
  paidOnline?: boolean;
}

/** Max split chips shown before collapsing the rest into an "…" chip */
const MAX_SPLIT_CHIPS = 2;

export function TableCard({
  table,
  splits,
  linkedTo = [],
  onSelect,
  booking,
  paidOnline = false,
}: TableCardProps) {
  const t = useT();
  // An occupied table with an open order reads as "ordered" (red).
  const status = STATUS_CONFIG[displayStatus(table.status, splits.length > 0)];
  const visibleSplits = splits.slice(0, MAX_SPLIT_CHIPS);
  const hiddenCount = splits.length - visibleSplits.length;

  return (
    <button
      type="button"
      onClick={() => onSelect(table)}
      className={cn(
        "relative flex h-36 w-36 shrink-0 grow-0 flex-col items-center justify-center gap-1.5 overflow-hidden rounded-xl border-2 p-3 transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        status.card,
        booking && (booking.late ? "border-fuchsia-600" : "border-violet-600"),
      )}
    >
      {booking && (
        <span
          title={booking.title}
          className={cn(
            "absolute left-1.5 top-1.5 max-w-[4.25rem] truncate rounded-full px-1.5 py-px text-[10px] font-semibold text-white",
            booking.late ? "bg-fuchsia-600" : "bg-violet-600",
          )}
        >
          {booking.text}
        </span>
      )}
      {linkedTo.length > 0 && (
        <span
          title={linkedTo.join(", ")}
          aria-label={`${t("links.badgeAria")}: ${linkedTo.join(", ")}`}
          className={cn(
            "absolute right-1.5 top-1.5 flex items-center gap-0.5 rounded-full bg-background/80 px-1.5 py-px text-[10px] font-semibold text-foreground/80",
            booking ? "max-w-[4.25rem]" : "max-w-[5.5rem]",
          )}
        >
          <Link2 className="h-3 w-3 shrink-0" />
          <span className="truncate">{linkedTo.join(", ")}</span>
        </span>
      )}
      <ParkedBadge tableId={table.id} />
      <span className="text-2xl font-bold">{table.name}</span>
      <span className="flex items-center gap-1 text-sm text-muted-foreground">
        <Users className="h-4 w-4" />
        {table.capacity}
      </span>
      <span
        className={cn(
          "rounded-full px-2.5 py-0.5 text-xs font-semibold",
          status.badge,
        )}
      >
        {t(status.labelKey)}
      </span>
      {paidOnline && <PaidOnlineBadge className="px-1.5 py-px text-[10px]" />}
      {splits.length > 0 && !paidOnline && (
        <span className="flex max-w-full items-center justify-center gap-1 overflow-hidden whitespace-nowrap">
          {visibleSplits.map((s, i) => (
            <span
              key={`${s ?? "whole"}-${i}`}
              className="max-w-[3.25rem] truncate rounded-full border border-foreground/20 bg-background/60 px-1.5 py-px text-[10px] font-medium text-foreground/80"
            >
              {s === null ? table.name : `${table.name}/${s}`}
            </span>
          ))}
          {hiddenCount > 0 && (
            <span className="shrink-0 rounded-full border border-foreground/20 bg-background/60 px-1.5 py-px text-[10px] font-medium text-foreground/80">
              …
            </span>
          )}
        </span>
      )}
    </button>
  );
}
