"use client";

import { useState } from "react";
import { Pause, ShoppingBag } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatMoney } from "@/lib/constants";
import { useT } from "@/lib/i18n/use-translation";
import { parkedTotal, type ParkedOrder } from "@/lib/parked/rules";
import { fetchTakeawayOrders } from "@/lib/takeaway/api";
import { cn } from "@/lib/utils";
import type { Order, RestaurantTable } from "@/lib/database.types";
import { useParkedOrders } from "@/stores/parked-store";

/** "⏸ 3 in attesa": every parked order, one tap from its table or take-away.
 * Hidden when there is none. */
export function ParkedCounter({
  tables,
  onOpenTable,
  onOpenTakeaway,
  className,
}: {
  tables: RestaurantTable[];
  onOpenTable: (table: RestaurantTable) => void;
  onOpenTakeaway: (order: Order) => void;
  className?: string;
}) {
  const t = useT();
  const { rows } = useParkedOrders();
  const [open, setOpen] = useState(false);
  const [takeaways, setTakeaways] = useState<Order[]>([]);

  if (rows.length === 0) return null;

  function show() {
    setOpen(true);
    // names are only needed once the list is on screen
    if (rows.some((r) => r.order_id)) {
      fetchTakeawayOrders("open")
        .then(setTakeaways)
        .catch(() => {});
    }
  }

  function entry(row: ParkedOrder) {
    const table = tables.find((tb) => tb.id === row.table_id);
    const order = takeaways.find((o) => o.id === row.order_id);
    const label = row.order_id
      ? (order?.customer_name ?? `#${order?.delivery_number ?? "…"}`)
      : `${table?.name ?? "…"}${row.subtable ? `/${row.subtable}` : ""}`;
    return (
      <li key={row.id}>
        <button
          type="button"
          disabled={row.order_id ? !order : !table}
          onClick={() => {
            setOpen(false);
            if (order) onOpenTakeaway(order);
            else if (table) onOpenTable(table);
          }}
          className="flex min-h-12 w-full items-center gap-3 rounded-xl border-2 border-dashed border-orange-500 bg-orange-500/5 px-3 text-left font-semibold"
        >
          {row.order_id && <ShoppingBag className="h-4 w-4 shrink-0" />}
          <span className="min-w-0 flex-1 truncate">{label}</span>
          <span className="tabular-nums">{formatMoney(parkedTotal(row))}</span>
        </button>
      </li>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={show}
        className={cn(
          "flex h-11 shrink-0 items-center gap-1.5 rounded-full border-2 border-orange-500 px-3 text-sm font-semibold text-orange-600 dark:text-orange-400",
          className,
        )}
      >
        <Pause className="h-4 w-4" />
        {t("parked.counter", { count: rows.length })}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("parked.counterTitle")}</DialogTitle>
          </DialogHeader>
          <ul className="flex max-h-[60vh] flex-col gap-2 overflow-y-auto">
            {rows.map(entry)}
          </ul>
        </DialogContent>
      </Dialog>
    </>
  );
}
