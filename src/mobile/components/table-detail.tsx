"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { DoorOpen, Plus, ReceiptText, SplitSquareHorizontal } from "lucide-react";
import { CoversPrompt } from "@/components/order/covers-prompt";
import {
  fetchOpenOrdersWithItems,
  fetchTables,
  type OrderWithItems,
} from "@/lib/api";
import { useT } from "@/lib/i18n/use-translation";
import { STATUS_CONFIG, displayStatus } from "@/lib/floor/status";
import { cn } from "@/lib/utils";
import type { RestaurantTable } from "@/lib/database.types";
import { menuLabelText, orderItemLabel } from "@/lib/menu-display";
import { mRoutes } from "@/mobile/lib/routes";
import { openTable } from "@/lib/qr-ordering/staff-api";
import { QR_OPEN_TABLE_ENABLED } from "@/lib/qr-ordering/helpers";
import { useAuthStore, usePermission } from "@/stores/auth-store";
import { MHeader } from "./m-header";
import { ParkedCards, useParkedFor } from "@/components/parked/parked-cards";
import { NewSplitForm } from "./new-split-form";

/**
 * One table: its open splits and what is on each. The two actions a waiter
 * standing at the table actually needs are full-width and unmissable.
 *
 * Deliberately does NOT mount useFloorData, which reads the whole floor: it
 * fetches just this table's orders instead.
 */
export function TableDetail({ tableId }: { tableId: string }) {
  const t = useT();
  const router = useRouter();
  const parked = useParkedFor({ tableId });
  const [table, setTable] = useState<RestaurantTable | null>(null);
  const [orders, setOrders] = useState<OrderWithItems[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  /** "Apri tavolo": asking for the covers */
  const [askCovers, setAskCovers] = useState(false);
  const [busy, setBusy] = useState(false);
  /** the "Sottoconto" picker under the two main buttons */
  const [newSplit, setNewSplit] = useState(false);
  const canTakeOrders = usePermission("take_orders");
  const userId = useAuthStore((s) => s.user?.id ?? null);

  const load = useCallback(async () => {
    try {
      const [all, open] = await Promise.all([
        fetchTables(),
        fetchOpenOrdersWithItems(tableId),
      ]);
      setTable(all.find((x) => x.id === tableId) ?? null);
      setOrders(open);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load table");
    } finally {
      setLoading(false);
    }
  }, [tableId]);

  useEffect(() => {
    void load();
  }, [load]);

  // a waiter's phone suspends constantly, and another device may have added a
  // round in the meantime
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [load]);

  // A free table (or one seated from Accoglienza) with no check yet: opening
  // it with its covers is what lets the guests order from the QR.
  const canOpen =
    QR_OPEN_TABLE_ENABLED &&
    canTakeOrders &&
    !loading &&
    !error &&
    table !== null &&
    orders.length === 0 &&
    (table.status === "available" || table.status === "occupied");

  async function confirmOpen(covers: number) {
    if (!table) return;
    setBusy(true);
    try {
      await openTable(table.id, covers, userId);
      toast.success(t("qr.open.done", { name: table.name, count: covers }));
      setAskCovers(false);
      await load();
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      toast.error(msg === "ALREADY_OPEN" ? t("qr.open.alreadyOpen") : msg || t("common.updateFailed"));
      await load();
    } finally {
      setBusy(false);
    }
  }

  const status = table
    ? STATUS_CONFIG[displayStatus(table.status, orders.length > 0)]
    : null;

  return (
    <>
      <MHeader
        title={table?.name ?? "…"}
        backHref={mRoutes.tables()}
        action={
          status && (
            <span
              className={cn(
                "mr-2 rounded-full px-2.5 py-1 text-xs font-semibold",
                status.badge,
              )}
            >
              {t(status.labelKey)}
            </span>
          )
        }
      />

      <div className="min-h-0 flex-1 overflow-y-auto">
        {error && (
          <p className="p-4 text-sm text-destructive">{t("m.loadFailed")}</p>
        )}
        {loading && (
          <p className="p-4 text-muted-foreground">{t("common.loading")}</p>
        )}

        <div className="flex flex-col gap-3 p-3">
        <div className="grid grid-cols-2 gap-2">
          <Link
            href={mRoutes.order(tableId)}
            className="flex min-h-14 items-center justify-center gap-2 rounded-xl bg-primary px-2 text-base font-semibold text-primary-foreground"
          >
            <Plus className="h-5 w-5 shrink-0" />
            {t("m.addOrder")}
          </Link>
          <button
            type="button"
            aria-expanded={newSplit}
            onClick={() => setNewSplit((v) => !v)}
            className={cn(
              "flex min-h-14 items-center justify-center gap-2 rounded-xl border-2 px-2 text-base font-semibold",
              newSplit && "border-primary bg-primary/10 text-primary",
            )}
          >
            <SplitSquareHorizontal className="h-5 w-5 shrink-0" />
            {t("m.splitButton")}
          </button>
        </div>

        {newSplit && (
          <div className="rounded-xl border bg-card p-3">
            <NewSplitForm
              tableId={tableId}
              openSplits={[
                ...orders.map((o) => o.subtable),
                ...parked.map((p) => p.subtable),
              ]}
            />
          </div>
        )}

        {canOpen && (
          <button
            type="button"
            onClick={() => setAskCovers(true)}
            className="flex min-h-14 items-center justify-center gap-2 rounded-xl border-2 text-base font-semibold"
          >
            <DoorOpen className="h-5 w-5" />
            {t("qr.open.button")}
          </button>
        )}

        <ParkedCards
          tableId={tableId}
          tableName={table?.name}
          onResumed={(row) => router.push(mRoutes.order(tableId, row.subtable))}
        />

        {orders.map((o) => {
          const label = o.subtable ?? t("pos.wholeTable");
          return (
          <div key={o.id} className="flex items-stretch overflow-hidden rounded-xl border bg-card">
          <Link
            href={mRoutes.bill(o.id)}
            className="flex min-w-0 flex-1 flex-col gap-2 p-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 font-semibold">
                <ReceiptText className="h-4 w-4 text-muted-foreground" />
                {label}
              </span>
              <span className="text-lg font-semibold tabular-nums">
                {o.total.toFixed(2)}
              </span>
            </div>
            <ul className="text-sm text-muted-foreground">
              {o.order_items.slice(0, 4).map((it) => (
                <li key={it.id} className="truncate">
                  {it.quantity}× {menuLabelText(orderItemLabel(it.menu_items, "—", it.custom_name))}
                </li>
              ))}
              {o.order_items.length > 4 && (
                <li>+{o.order_items.length - 4}</li>
              )}
            </ul>
            </Link>
            <Link
              href={mRoutes.order(tableId, o.subtable)}
              aria-label={t("m.addToSplitAria", { name: label })}
              className="flex w-16 shrink-0 items-center justify-center border-l text-primary active:bg-accent"
            >
              <Plus className="h-6 w-6" />
            </Link>
          </div>
          );
        })}
        </div>
      </div>

      {askCovers && table && (
        <div className="fixed inset-0 z-50 flex flex-col justify-center bg-black/50 p-4 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]">
          <CoversPrompt
            initial={table.capacity}
            busy={busy}
            confirmLabel={t("qr.open.confirm")}
            onConfirm={(n) => void confirmOpen(n)}
            onCancel={() => setAskCovers(false)}
          />
        </div>
      )}
    </>
  );
}
