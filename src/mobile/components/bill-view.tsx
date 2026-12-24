"use client";

import { useRouter } from "next/navigation";
import { ParkedCards } from "@/components/parked/parked-cards";
import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  ArrowRightLeft,
  ChefHat,
  Plus,
  Printer,
  TriangleAlert,
  Users,
  Wallet,
} from "lucide-react";
import { CoversChip, CoversPrompt } from "@/components/order/covers-prompt";
import {
  PickupChip,
  PickupTimeControl,
} from "@/components/takeaway/pickup-time-control";
import { useOrderActions } from "@/hooks/use-order-actions";
import { type OrderItemWithName, updateOrderCovers } from "@/lib/api";
import { formatMoney } from "@/lib/constants";
import { orderItemLabel } from "@/lib/menu-display";
import { PaidOnlineBadge, QrLineIcon } from "@/lib/qr-ordering/badges";
import { onlinePaidTotal } from "@/lib/qr-ordering/helpers";
import { useT } from "@/lib/i18n/use-translation";
import { remainingBalanceCents } from "@/lib/money";
import { collapseCoperto } from "@/lib/pos/coperto";
import { portionRows } from "@/lib/pos/portions";
import { parseModifiers } from "@/lib/printing/route-order";
import { calcTotals, lineUnitPrice, useTicketStore } from "@/stores/ticket-store";
import { usePermission } from "@/stores/auth-store";
import { cn } from "@/lib/utils";
import { mRoutes } from "@/mobile/lib/routes";
import { useBill } from "@/mobile/hooks/use-bill";
import { useBillTarget } from "@/mobile/hooks/use-bill-target";
import { ReprintSheet } from "./reprint-sheet";
import { MHeader } from "./m-header";

/** A settled bill, a cancelled one, and a bad id all look the same from here:
 *  the order id no longer resolves. Say so — a back gesture off a checkout
 *  lands on exactly this. */
function ClosedBill() {
  const t = useT();
  return (
    <>
      <MHeader title={t("m.billClosed")} backHref={mRoutes.tables()} />
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-muted-foreground">{t("m.billClosedBody")}</p>
        <Link
          href={mRoutes.tables()}
          className="flex min-h-12 items-center rounded-xl bg-primary px-5 text-base font-semibold text-primary-foreground"
        >
          {t("m.backToTables")}
        </Link>
      </div>
    </>
  );
}

/**
 * Bill order: the cover charge first (it's the guest count, not a dish),
 * then grouped by the menu's own category order, alphabetically within
 * each category — a conto a waiter can scan by section instead of by
 * whatever order the items were rung in.
 */
function sortedForBill(items: OrderItemWithName[]): OrderItemWithName[] {
  const key = (i: OrderItemWithName) => {
    if (i.menu_items?.is_coperto) return { group: -1, name: "" };
    return {
      group: i.menu_items?.categories?.sort_order ?? Number.MAX_SAFE_INTEGER,
      name: orderItemLabel(i.menu_items, "", i.custom_name).title,
    };
  };
  return [...items].sort((a, b) => {
    const ka = key(a);
    const kb = key(b);
    return (
      ka.group - kb.group ||
      ka.name.localeCompare(kb.name, undefined, { numeric: true })
    );
  });
}

/**
 * One bill: what is on it, what has already been paid, what is left. Compact
 * rows where the dish name leads; totals and actions in a fixed footer in the
 * thumb zone.
 *
 * Payment lives one route further on (/pay) rather than in a sheet, so the OS
 * back gesture is the cancel affordance and no focus trap fights the keyboard.
 */
export function BillView({ orderId }: { orderId: string }) {
  const t = useT();
  const canCheckout = usePermission("checkout_orders");
  const canTakeOrders = usePermission("take_orders");
  const router = useRouter();
  const { bill, tableName, label, closed, loading, error, refresh } =
    useBill(orderId);
  useBillTarget(bill, tableName);

  // Unsent lines for *this* bill's target — the binding above is what makes
  // that true. They are not on the bill yet, so they are not in any total here.
  const lines = useTicketStore((s) => s.lines);
  const pendingCount = lines.reduce((n, l) => n + l.quantity, 0);
  const pendingTotal = calcTotals(
    lines.map((l) => ({ unitPrice: lineUnitPrice(l), quantity: l.quantity })),
    bill?.order.tax_rate ?? undefined,
  ).total;

  const { send, preReceipt, busy, covers } = useOrderActions({
    openOrder: bill,
    onOrderChanged: refresh,
  });
  const [coversOpen, setCoversOpen] = useState(false);
  // Ristampa comande (2026-12-18)
  const [reprintOpen, setReprintOpen] = useState(false);

  async function handleCovers(next: number) {
    if (!bill) return;
    try {
      await updateOrderCovers(bill.order.id, next);
      await refresh();
      toast.success(t("pos.coversUpdated", { count: next }));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("pos.coversUpdateFailed"));
      return;
    }
    setCoversOpen(false);
  }

  if (closed) return <ClosedBill />;

  if (!bill) {
    return (
      <>
        <MHeader title="…" backHref={mRoutes.tables()} />
        <div className="p-4 text-muted-foreground">
          {error ? (
            <span className="text-destructive">{t("m.loadFailed")}</span>
          ) : loading ? (
            t("common.loading")
          ) : null}
        </div>
      </>
    );
  }

  const { order, items, payments } = bill;
  const balanceCents = remainingBalanceCents(order, payments);
  const backHref = order.table_id
    ? mRoutes.table(order.table_id)
    : order.order_type === "takeaway"
      ? mRoutes.takeaway()
      : mRoutes.bills();
  // Paying a bill that has unsent items would settle the wrong amount, so the
  // send is offered first rather than folded silently into the charge.
  const blockedByPending = lines.length > 0;

  const canAdd = Boolean(
    canTakeOrders && (order.table_id || order.order_type === "takeaway"),
  );
  const canMove = Boolean(
    canTakeOrders && order.order_type === "dine_in" && order.table_id,
  );
  const actionBtn =
    "flex h-12 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl px-2 text-center text-sm font-semibold leading-tight";

  return (
    <>
      <MHeader
        title={label || "…"}
        backHref={backHref}
        action={
          order.order_type === "dine_in" ? (
            <CoversChip
              covers={covers}
              onClick={() => setCoversOpen(true)}
              className="mr-1 h-8 px-2.5"
            />
          ) : order.order_type === "takeaway" ? (
            // same permission as the order screen, where the time is also edited
            canTakeOrders ? (
              <PickupTimeControl
                orderId={order.id}
                pickupAt={order.pickup_at}
                onChanged={refresh}
                className="mr-1 h-11"
              />
            ) : (
              order.pickup_at !== null && (
                <PickupChip pickupAt={order.pickup_at} className="mr-1 h-11" />
              )
            )
          ) : null
        }
      />

      {/* The bill is where a wrong guest count actually gets noticed, so the
          correction is available right here rather than back at the order
          screen. */}
      {coversOpen && (
        <div className="fixed inset-0 z-50 flex flex-col justify-center bg-black/50 p-4 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]">
          <CoversPrompt
            initial={covers ?? 2}
            busy={busy}
            onConfirm={(n) => void handleCovers(n)}
            onCancel={() => setCoversOpen(false)}
          />
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
        <ParkedCards
            {...(order.order_type === "takeaway"
              ? { orderId: order.id }
              : { tableId: order.table_id ?? undefined, subtable: order.subtable })}
            onResumed={(row) =>
              router.push(
                row.order_id
                  ? mRoutes.takeawayOrder(row.order_id)
                  : mRoutes.order(row.table_id!, row.subtable),
              )
            }
            className="mb-3"
          />
        {blockedByPending && (
          <div className="mb-2 flex flex-col gap-2 rounded-xl border border-amber-500/60 bg-amber-500/10 p-2.5">
            <p className="flex items-start gap-2 text-sm">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>
                {t(
                  pendingCount === 1
                    ? "m.pendingNotOnBillOne"
                    : "m.pendingNotOnBill",
                  { count: pendingCount, amount: formatMoney(pendingTotal) },
                )}
              </span>
            </p>
            {canTakeOrders && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void send()}
                className="flex h-12 items-center justify-center gap-2 rounded-lg bg-primary text-base font-semibold text-primary-foreground disabled:opacity-50"
              >
                <ChefHat className="h-5 w-5" />
                {t("pos.sendToKitchenBtn")}
              </button>
            )}
          </div>
        )}

        <ul className="flex flex-col divide-y">
          {sortedForBill(collapseCoperto(items)).map((i) => {
            // labelled the same way the menu labelled it: pizze and bruschette
            // by codice, with the toppings on the line underneath
            const label = orderItemLabel(i.menu_items, t("floor.itemFallback"), i.custom_name);
            const name =
              label.title + (i.fraction_of ? ` (1/${i.fraction_of})` : "");
            const paid = i.paid_by_payment_id !== null;
            const isCoperto = i.menu_items?.is_coperto ?? false;
            // The bill carries no per-line controls, so there is nothing here
            // to lock down — but a waiter who spots a wrong cover charge will
            // reach for this row first. An unpaid one opens the count that
            // produced it; a paid one is settled and stays put.
            const Row = isCoperto && !paid ? "button" : "div";
            return (
              <li key={i.id} className="py-1.5">
                <Row
                  {...(isCoperto && !paid
                    ? {
                        type: "button" as const,
                        onClick: () => setCoversOpen(true),
                        "aria-label": t("pos.coversEditAria"),
                      }
                    : {})}
                  className={cn(
                    "flex w-full items-baseline gap-1.5 text-left",
                    paid && "text-muted-foreground line-through",
                  )}
                >
                  <span className="w-7 shrink-0 text-sm tabular-nums text-muted-foreground">
                    {i.quantity}×
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="flex items-baseline gap-1.5 text-base font-medium leading-snug">
                      {isCoperto && (
                        <Users className="h-4 w-4 shrink-0 self-center text-muted-foreground" />
                      )}
                      {i.source === "qr" && <QrLineIcon className="self-center" />}
                      {name}
                    </span>
                    {label.ingredients && (
                      <span className="text-sm leading-snug text-muted-foreground">
                        {label.ingredients}
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 text-base tabular-nums">
                    {formatMoney(i.unit_price * i.quantity)}
                  </span>
                </Row>
                {portionRows(i.order_item_modifiers ?? []).map(({ key, mod, name }) => (
                  <div
                    key={key}
                    className="pl-[2.125rem] text-sm leading-snug text-muted-foreground"
                  >
                    {mod.is_removal ? "−" : "+"} {name}
                  </div>
                ))}
                {parseModifiers(i.notes).map((n) => (
                  <div
                    key={`note:${n}`}
                    className="pl-[2.125rem] text-sm italic leading-snug text-muted-foreground"
                  >
                    {n}
                  </div>
                ))}
                {paid && (
                  <div className="pl-[2.125rem] text-xs font-medium uppercase text-emerald-600">
                    {t("pos.paid")}
                  </div>
                )}
              </li>
            );
          })}
        </ul>

        {/* Payments already taken stay in the scroll area: a split bill with
            many shares would otherwise grow the fixed footer and crush the
            list. The amount still due is in the footer. */}
        {(payments.length > 0 || onlinePaidTotal(payments) > 0) && (
          <div className="mt-2 flex flex-col gap-0.5 border-t pt-2">
            {payments.map((p) => (
              <div
                key={p.id}
                className="flex justify-between text-sm text-emerald-600"
              >
                <span>
                  {p.method === "online"
                    ? t("qr.pos.onlinePayment")
                    : p.kind === "even"
                      ? t("pos.allaRomanaShare")
                      : t("pos.itemsPayment")}
                </span>
                <span className="tabular-nums">−{formatMoney(p.amount)}</span>
              </div>
            ))}

            {onlinePaidTotal(payments) > 0 && (
              <PaidOnlineBadge
                amount={formatMoney(onlinePaidTotal(payments))}
                className="mt-1 self-start"
              />
            )}
          </div>
        )}
      </div>

      {/* Fixed footer (a shrink-0 sibling of the scroll region): totals, then
          the actions right under them in the thumb zone. */}
      <div className="shrink-0 border-t bg-card px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2">
        <div className="flex items-baseline justify-between gap-2 text-xs text-muted-foreground">
          <span className="tabular-nums">
            {t("uiab.bBill.totalsSmall", {
              net: formatMoney(order.subtotal),
              tax: formatMoney(order.tax),
            })}
          </span>
          {payments.length > 0 && (
            <span className="tabular-nums">
              {t("uiab.bBill.totalSmall", { amount: formatMoney(order.total) })}
            </span>
          )}
        </div>
        <div className="flex items-baseline justify-between">
          <span className="text-base font-semibold">
            {payments.length > 0 ? t("pos.balanceDue") : t("pos.total")}
          </span>
          <span className="text-2xl font-bold tabular-nums">
            {payments.length > 0
              ? formatMoney(balanceCents / 100)
              : formatMoney(order.total)}
          </span>
        </div>

        <div className="mt-2 flex gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void preReceipt()}
            className={cn(actionBtn, "border disabled:opacity-50")}
          >
            <Printer className="h-4 w-4 shrink-0" />
            {t("uiab.bBill.printBill")}
          </button>
          {canAdd && order.table_id ? (
            <Link
              href={mRoutes.order(order.table_id, order.subtable)}
              aria-label={t("m.addOrder")}
              className={cn(actionBtn, "border")}
            >
              <Plus className="h-4 w-4 shrink-0" />
              {t("uiab.bBill.add")}
            </Link>
          ) : canAdd ? (
            <Link
              href={mRoutes.takeawayOrder(orderId)}
              aria-label={t("m.addOrder")}
              className={cn(actionBtn, "border")}
            >
              <Plus className="h-4 w-4 shrink-0" />
              {t("uiab.bBill.add")}
            </Link>
          ) : null}
          {canCheckout &&
            // Unsent lines are not in this total, so paying now would settle
            // the wrong amount: the link becomes an inert button until they
            // are sent.
            (blockedByPending ? (
              <button
                type="button"
                disabled
                className={cn(
                  actionBtn,
                  "bg-primary text-primary-foreground opacity-50",
                )}
              >
                <Wallet className="h-4 w-4 shrink-0" />
                {t("uiab.bBill.pay")}
              </button>
            ) : (
              <Link
                href={mRoutes.pay(orderId)}
                className={cn(actionBtn, "bg-primary text-primary-foreground")}
              >
                <Wallet className="h-4 w-4 shrink-0" />
                {t("uiab.bBill.pay")}
              </Link>
            ))}
        </div>

        {canMove && (
          <Link
            href={mRoutes.move(orderId)}
            className="mt-1 flex h-10 items-center justify-center gap-1.5 text-sm font-medium text-muted-foreground"
          >
            <ArrowRightLeft className="h-4 w-4" />
            {t("move.button")}
          </Link>
        )}

        {items.some((i) => !i.menu_items?.is_coperto) && (
          <>
            <button
              type="button"
              onClick={() => setReprintOpen(true)}
              className="mt-1 flex h-10 w-full items-center justify-center gap-1.5 text-sm font-medium text-muted-foreground"
            >
              <Printer className="h-4 w-4" />
              {t("reprint.button")}
            </button>
            <ReprintSheet
              orderId={orderId}
              items={items}
              open={reprintOpen}
              onClose={() => setReprintOpen(false)}
            />
          </>
        )}
      </div>
    </>
  );
}
