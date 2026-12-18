"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ParkedCards, useParkedFor } from "@/components/parked/parked-cards";
import { toast } from "sonner";
import {
  ArrowRightLeft,
  Check,
  ChevronRight,
  Link2,
  Plus,
  ReceiptText,
  SplitSquareHorizontal,
  Trash2,
  X,
} from "lucide-react";
import { updateTableStatus } from "@/lib/api";
import type {
  Order,
  RestaurantTable,
  TableLink,
  TableStatus,
} from "@/lib/database.types";
import { STATUS_CONFIG, displayStatus } from "@/lib/floor/status";
import { useT } from "@/lib/i18n/use-translation";
import { cn } from "@/lib/utils";
import { usePermission } from "@/stores/auth-store";
import { mRoutes } from "@/mobile/lib/routes";
import { LinkTablesSheet } from "./link-tables-sheet";
import { NewSplitForm } from "./new-split-form";

/**
 * Long press on a table (grid or map): everything a waiter does to a table
 * without first opening it — add a round, start a sottoconto, link it to
 * other tables, move a bill elsewhere, set it free/dirty.
 *
 * Gates mirror the existing screens, so no new permission was needed:
 * ordering, splits, links and cambio tavolo are `take_orders` (the cassa's
 * own rule for the same ⋯ menu), the table's status is `manage_tables`
 * (what seating already requires). A Host sees only the status.
 */
export function TableActionsSheet({
  table,
  orders,
  tables,
  links,
  onClose,
  onChanged,
}: {
  table: RestaurantTable;
  /** This table's open dine-in orders (one per split) */
  orders: Order[];
  tables: RestaurantTable[];
  links: TableLink[];
  onClose: () => void;
  onChanged: () => Promise<void>;
}) {
  const t = useT();
  const canTakeOrders = usePermission("take_orders");
  const canManageTables = usePermission("manage_tables");
  const [view, setView] = useState<"menu" | "split" | "move">("menu");
  const [linkOpen, setLinkOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const parked = useParkedFor({ tableId: table.id }).length > 0;

  const status = STATUS_CONFIG[displayStatus(table.status, orders.length > 0)];
  const splitLabel = (o: Order) => o.subtable ?? t("pos.wholeTable");

  async function setStatus(next: TableStatus) {
    setBusy(true);
    try {
      await updateTableStatus(table.id, next);
      await onChanged();
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("common.updateFailed"));
    } finally {
      setBusy(false);
    }
  }

  const row =
    "flex min-h-14 w-full items-center gap-3 rounded-xl border px-4 text-left text-base font-medium active:bg-accent disabled:opacity-50";

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex flex-col justify-end bg-black/50"
        // a tap on the dim backdrop, not on the sheet itself
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div
          role="dialog"
          aria-modal
          aria-label={t("m.tableActions", { name: table.name })}
          className="max-h-[85dvh] overflow-y-auto rounded-t-2xl bg-card p-4 pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]"
        >
          <div className="mb-3 flex items-center gap-2">
            <h2 className="min-w-0 flex-1 truncate text-xl font-bold">
              {t("m.tableActions", { name: table.name })}
            </h2>
            <span
              className={cn(
                "rounded-full px-2.5 py-1 text-xs font-semibold",
                status.badge,
              )}
            >
              {t(status.labelKey)}
            </span>
            <button
              type="button"
              aria-label={t("common.close")}
              onClick={onClose}
              className="flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {view === "menu" && (
            <div className="flex flex-col gap-2">
              <ParkedCards
                tableId={table.id}
                tableName={table.name}
                onResumed={(row) => {
                  onClose();
                  router.push(mRoutes.order(table.id, row.subtable));
                }}
              />
              {canTakeOrders && (
                <Link href={mRoutes.order(table.id)} className={row}>
                  <Plus className="h-5 w-5 text-primary" />
                  <span className="flex-1">{t("m.addOrder")}</span>
                </Link>
              )}
              {canTakeOrders && (
                <button type="button" onClick={() => setView("split")} className={row}>
                  <SplitSquareHorizontal className="h-5 w-5 text-primary" />
                  <span className="flex-1">{t("cassa.header.newSplit")}</span>
                  <ChevronRight className="h-5 w-5 text-muted-foreground" />
                </button>
              )}
              {canTakeOrders && (
                <button type="button" onClick={() => setLinkOpen(true)} className={row}>
                  <Link2 className="h-5 w-5 text-primary" />
                  <span className="flex-1">{t("cassa.header.linkTables")}</span>
                </button>
              )}
              {canTakeOrders &&
                orders.length > 0 &&
                (orders.length === 1 ? (
                  <Link href={mRoutes.move(orders[0].id)} className={row}>
                    <ArrowRightLeft className="h-5 w-5 text-primary" />
                    <span className="flex-1">{t("move.button")}</span>
                  </Link>
                ) : (
                  <button type="button" onClick={() => setView("move")} className={row}>
                    <ArrowRightLeft className="h-5 w-5 text-primary" />
                    <span className="flex-1">{t("move.button")}</span>
                    <ChevronRight className="h-5 w-5 text-muted-foreground" />
                  </button>
                ))}

              {orders.length > 0 && (
                <>
                  <h3 className="mt-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {t("m.openBills")}
                  </h3>
                  {orders.map((o) => (
                    <Link key={o.id} href={mRoutes.bill(o.id)} className={row}>
                      <ReceiptText className="h-5 w-5 text-muted-foreground" />
                      <span className="flex-1 truncate">{splitLabel(o)}</span>
                      <span className="tabular-nums font-semibold">
                        {o.total.toFixed(2)}
                      </span>
                    </Link>
                  ))}
                </>
              )}

              {/* only a table with nothing open can be set free or dirty —
                  the same rule as the post-checkout prompt */}
              {canManageTables && parked && (
                <p className="text-sm text-muted-foreground">
                  {t("parked.keepsTable")}
                </p>
              )}
              {canManageTables && orders.length === 0 && !parked && (
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busy || table.status === "available"}
                    onClick={() => void setStatus("available")}
                    className={cn(row, "justify-center")}
                  >
                    <Check className="h-5 w-5" />
                    {t("pos.markAvailable")}
                  </button>
                  <button
                    type="button"
                    disabled={busy || table.status === "dirty"}
                    onClick={() => void setStatus("dirty")}
                    className={cn(row, "justify-center")}
                  >
                    <Trash2 className="h-5 w-5" />
                    {t("pos.markDirty")}
                  </button>
                </div>
              )}

              <Link
                href={mRoutes.table(table.id)}
                className="mt-1 flex min-h-12 items-center justify-center text-sm font-medium text-muted-foreground"
              >
                {t("m.openTableDetail")}
              </Link>
            </div>
          )}

          {view === "split" && (
            <NewSplitForm
              tableId={table.id}
              openSplits={orders.map((o) => o.subtable)}
              onBack={() => setView("menu")}
            />
          )}

          {view === "move" && (
            <div className="flex flex-col gap-2">
              <p className="text-sm text-muted-foreground">{t("m.moveWhich")}</p>
              {orders.map((o) => (
                <Link key={o.id} href={mRoutes.move(o.id)} className={row}>
                  <ArrowRightLeft className="h-5 w-5 text-muted-foreground" />
                  <span className="flex-1 truncate">{splitLabel(o)}</span>
                  <span className="tabular-nums font-semibold">{o.total.toFixed(2)}</span>
                </Link>
              ))}
              <button
                type="button"
                onClick={() => setView("menu")}
                className="min-h-12 text-sm font-medium text-muted-foreground"
              >
                {t("common.back")}
              </button>
            </div>
          )}
        </div>
      </div>

      {linkOpen && (
        <LinkTablesSheet
          target={{ tableId: table.id, subtable: null }}
          label={table.name}
          tables={tables}
          links={links}
          onClose={() => setLinkOpen(false)}
          onChanged={onChanged}
        />
      )}
    </>
  );
}
