"use client";

import { Pause } from "lucide-react";
import { useT } from "@/lib/i18n/use-translation";
import { useParkedOrders } from "@/stores/parked-store";

/** ⏸ in the bottom-left corner of a table card with a parked order */
export function ParkedBadge({ tableId }: { tableId: string }) {
  const t = useT();
  const { rows } = useParkedOrders();
  if (!rows.some((r) => r.table_id === tableId)) return null;
  return (
    <span
      title={t("parked.waiting")}
      aria-label={t("parked.waiting")}
      className="absolute bottom-1.5 left-1.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-background bg-orange-500 text-white"
    >
      <Pause className="h-2.5 w-2.5 fill-current" />
    </span>
  );
}
