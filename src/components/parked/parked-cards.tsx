"use client";

import { useState } from "react";
import { Pause, Play, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useParkActions } from "@/hooks/use-park-actions";
import { formatMoney } from "@/lib/constants";
import { useT } from "@/lib/i18n/use-translation";
import { deviceId } from "@/lib/parked/device-id";
import { parkedTotal, type ParkedOrder } from "@/lib/parked/rules";
import { portionRows } from "@/lib/pos/portions";
import { cn } from "@/lib/utils";
import { useParkedOrders } from "@/stores/parked-store";
import { lineUnitPrice, useTicketStore } from "@/stores/ticket-store";

/** Which parked orders a screen is about */
export interface ParkedScope {
  tableId?: string;
  /** Narrow a table to one split (null = whole table); omit for all */
  subtable?: string | null;
  orderId?: string;
}

/** The parked orders of a table or take-away, minus the ones whose lines are on
 * this device's ticket right now */
export function useParkedFor({ tableId, subtable, orderId }: ParkedScope) {
  const { rows } = useParkedOrders();
  const claims = useTicketStore((s) => s.claims);
  const held = new Set(Object.values(claims));
  return rows.filter(
    (r) =>
      !held.has(r.id) &&
      (orderId
        ? r.order_id === orderId
        : !!tableId &&
          r.table_id === tableId &&
          (subtable === undefined || r.subtable === subtable)),
  );
}

interface CardProps {
  row: ParkedOrder;
  label?: string;
  /** Lines are on the ticket now: go where they can be worked on */
  onResumed?: (row: ParkedOrder) => void;
  /** Before claiming (the till targets the table first) */
  onResume?: (row: ParkedOrder) => void;
}

function ParkedCard({ row, label, onResume, onResumed }: CardProps) {
  const t = useT();
  const { resume, discard } = useParkActions();
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<"take" | "discard" | null>(null);
  const other = !!row.claimed_by && row.claimed_by !== deviceId();
  const holder = row.claimed_name ?? t("parked.someone");
  const time = new Date(row.parked_at).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });

  async function doResume() {
    setBusy(true);
    setConfirm(null);
    onResume?.(row);
    const ok = await resume(row, other);
    setBusy(false);
    if (ok) onResumed?.(row);
  }

  async function doDiscard() {
    setBusy(true);
    setConfirm(null);
    await discard(row);
    setBusy(false);
  }

  return (
    <div className="rounded-xl border-2 border-dashed border-orange-500 bg-orange-500/5 p-3">
      <div className="flex items-baseline justify-between gap-2">
        <span className="flex items-center gap-1.5 font-semibold text-orange-600 dark:text-orange-400">
          <Pause className="h-4 w-4 shrink-0" />
          {t("parked.waiting")}
          {label && <span className="text-foreground">· {label}</span>}
        </span>
        <span className="font-semibold tabular-nums">
          {formatMoney(parkedTotal(row))}
        </span>
      </div>
      <p className="text-xs text-muted-foreground">
        {other
          ? t("parked.editingBy", { name: holder })
          : [row.parked_name, time].filter(Boolean).join(" · ")}
      </p>
      <ul className="mt-1.5 text-sm">
        {row.lines.map((l) => (
          <li key={l.lineId}>
            <div className="flex justify-between gap-2">
              <span className="min-w-0 truncate">
                {l.quantity}× {l.name}
              </span>
              <span className="shrink-0 tabular-nums text-muted-foreground">
                {formatMoney(lineUnitPrice(l) * l.quantity)}
              </span>
            </div>
            {(l.modifiers.length > 0 || !!l.notes?.length) && (
              <p className="pl-5 text-xs text-muted-foreground">
                {[
                  ...portionRows(l.modifiers).map(
                    ({ mod, name }) => `${mod.isRemoval ? "−" : "+"} ${name}`,
                  ),
                  ...(l.notes ?? []),
                ].join(", ")}
              </p>
            )}
          </li>
        ))}
      </ul>
      <div className="mt-2 flex gap-2">
        <Button
          className="h-11 flex-1 bg-orange-500 text-white hover:bg-orange-600"
          disabled={busy}
          onClick={() => (other ? setConfirm("take") : void doResume())}
        >
          <Play className="mr-1.5 h-4 w-4" />
          {t(other ? "parked.takeOver" : "parked.resume")}
        </Button>
        <Button
          variant="outline"
          className="h-11"
          disabled={busy}
          aria-label={t("parked.discard")}
          onClick={() => setConfirm("discard")}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>

      <Dialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>
              {confirm === "take"
                ? t("parked.takeOverConfirm", { name: holder })
                : t("parked.discardConfirm")}
            </DialogTitle>
          </DialogHeader>
          <div className="flex justify-end gap-3">
            <Button variant="outline" className="h-12" onClick={() => setConfirm(null)}>
              {t("parked.cancel")}
            </Button>
            <Button
              variant={confirm === "discard" ? "destructive" : "default"}
              className="h-12"
              onClick={() => void (confirm === "take" ? doResume() : doDiscard())}
            >
              {t(confirm === "take" ? "parked.takeOver" : "parked.discard")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** One "In attesa di invio" card per parked order; nothing when there is none */
export function ParkedCards({
  tableName,
  onResume,
  onResumed,
  className,
  ...scope
}: ParkedScope & {
  tableName?: string;
  onResume?: (row: ParkedOrder) => void;
  onResumed?: (row: ParkedOrder) => void;
  className?: string;
}) {
  const rows = useParkedFor(scope);
  if (rows.length === 0) return null;
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      {rows.map((row) => (
        <ParkedCard
          key={row.id}
          row={row}
          label={
            tableName && row.subtable
              ? `${tableName}/${row.subtable}`
              : undefined
          }
          onResume={onResume}
          onResumed={onResumed}
        />
      ))}
    </div>
  );
}
