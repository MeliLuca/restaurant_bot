"use client";

import { useMemo, useRef, useState } from "react";
import { tillErrorText } from "@/lib/qr-ordering/helpers";
import { toast } from "sonner";
import { Banknote, Check, Divide, Minus, Plus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  payEvenShare,
  payForItemUnits,
  printPartialReceipt,
  remainingBalanceCents,
  splitCopertoPerGuest,
  splitItemIntoFractions,
  type OpenOrder,
  type PaymentResult,
} from "@/lib/api";
import { formatMoney } from "@/lib/constants";
import { menuLabelText, orderItemLabel } from "@/lib/menu-display";
import {
  evenSharesLeft,
  evenSharesPaid,
  pickedUnits,
  previewEvenShareCents,
  previewUnitsPaymentCents,
  stepPick,
  togglePick,
  type UnitPicks,
} from "@/lib/pos/bill-preview";
import { useT, type TFn } from "@/lib/i18n/use-translation";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";

interface SplitBillDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  openOrder: OpenOrder;
  targetLabel: string;
  /** Refetch the open order after a payment / fraction split */
  onPaymentsChanged: () => Promise<void>;
  /** The last payment settled the bill — order is closed. The flag is true when
   * the whole table is now free (caller asks dirty vs. available). */
  onOrderClosed: (tableClosed: boolean) => void;
}

function itemDisplayName(item: OpenOrder["items"][number], t: TFn): string {
  // one line, so a code-named item carries its toppings inline — "1202" alone
  // would leave the picker unable to tell two pizzas apart
  const base = menuLabelText(orderItemLabel(item.menu_items, t("floor.itemFallback"), item.custom_name));
  return item.fraction_of ? `${base} (1/${item.fraction_of})` : base;
}

export function SplitBillDialog({
  open,
  onOpenChange,
  openOrder,
  targetLabel,
  onPaymentsChanged,
  onOrderClosed,
}: SplitBillDialogProps) {
  const t = useT();
  const userId = useAuthStore((s) => s.user?.id ?? null);
  const [busy, setBusy] = useState(false);
  const [people, setPeople] = useState(2);
  // units picked per line: 2 caffè on one line can be paid 1 at a time
  const [picks, setPicks] = useState<UnitPicks>(new Map());
  const [splittingItemId, setSplittingItemId] = useState<string | null>(null);
  // orders whose coperto this dialog has already expanded — the call is
  // idempotent, this only spares the round trip on every tab switch
  const copertoSplit = useRef<string | null>(null);

  const { order, items, payments } = openOrder;
  const remainingCents = remainingBalanceCents(order, payments);
  const unpaid = items.filter((i) => i.paid_by_payment_id === null);

  // Shares already taken count against the chosen head-count; the math always
  // works off the live remaining balance, so changing N mid-way stays exact.
  const evenPaid = evenSharesPaid(payments);
  const sharesLeft = evenSharesLeft(payments, people);
  const nextShareCents = previewEvenShareCents(order, payments, sharesLeft);

  const selectedItems = useMemo(
    () => unpaid.filter((i) => picks.has(i.id)),
    [unpaid, picks],
  );
  const selectedUnits = pickedUnits(picks);
  // Same math payForItems uses after the split, so the label cannot disagree
  // with the charge.
  const selectionCents = previewUnitsPaymentCents(order, items, payments, picks);

  /**
   * Entering the by-item tab turns the cover charge into one line per guest,
   * so each customer can pick up their own coperto with their own dishes
   * instead of the whole table's landing on whoever pays first.
   */
  async function ensureCopertoSplit() {
    if (copertoSplit.current === order.id) return;
    copertoSplit.current = order.id;
    setBusy(true);
    try {
      if (await splitCopertoPerGuest(order.id)) await onPaymentsChanged();
    } catch (e) {
      copertoSplit.current = null;
      toast.error(e instanceof Error ? e.message : t("pos.couldNotSplit"));
    } finally {
      setBusy(false);
    }
  }

  async function afterPayment(result: PaymentResult) {
    await onPaymentsChanged();
    if (result.orderClosed) {
      onOpenChange(false);
      onOrderClosed(result.tableClosed);
    } else {
      toast.success(
        t("pos.paidToGo", {
          paid: formatMoney(result.paidAmount),
          remaining: formatMoney(result.remainingCents / 100),
        }),
      );
    }
  }

  async function handleEvenShare() {
    setBusy(true);
    try {
      const result = await payEvenShare(order.id, sharesLeft, userId);
      await afterPayment(result);
    } catch (e) {
      toast.error(tillErrorText(e, t, "pos.paymentFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function handlePaySelected() {
    if (selectedItems.length === 0) return;
    setBusy(true);
    try {
      const result = await payForItemUnits(
        order.id,
        new Map(Array.from(picks).filter(([id]) => selectedItems.some((i) => i.id === id))),
        userId,
      );
      setPicks(new Map());
      // Partial receipt with ONLY the items just paid — best-effort print
      const [print] = await Promise.allSettled([
        printPartialReceipt(order.id, result.paidItemIds, result.paidAmount),
      ]);
      if (print.status === "rejected") {
        toast.warning(
          print.reason instanceof Error
            ? print.reason.message
            : t("pos.partialReceiptFailed"),
        );
      } else {
        const offline = print.value.filter((j) => !j.ok);
        if (offline.length > 0) {
          toast.warning(
            t("pos.printerOffline", {
              printers: offline.map((j) => j.printerName).join(", "),
            }),
          );
        }
      }
      await afterPayment(result);
    } catch (e) {
      toast.error(tillErrorText(e, t, "pos.paymentFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function handleFraction(itemId: string, parts: number) {
    setBusy(true);
    try {
      await splitItemIntoFractions(order.id, itemId, parts);
      setSplittingItemId(null);
      setPicks((prev) => {
        const next = new Map(prev);
        next.delete(itemId);
        return next;
      });
      await onPaymentsChanged();
      toast.success(t("pos.itemSplit", { count: parts }));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("pos.couldNotSplit"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85vh] flex-col sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("pos.splitBill", { label: targetLabel })}</DialogTitle>
          <DialogDescription>{t("pos.splitBillDesc")}</DialogDescription>
        </DialogHeader>

        <div className="flex items-baseline justify-between rounded-md bg-muted px-3 py-2">
          <span className="text-sm text-muted-foreground">
            {t("pos.balanceDue")}
          </span>
          <span className="text-xl font-semibold tabular-nums">
            {formatMoney(remainingCents / 100)}
          </span>
        </div>

        <Tabs
          defaultValue="even"
          className="flex min-h-0 flex-1 flex-col"
          onValueChange={(value) => {
            if (value === "items") void ensureCopertoSplit();
          }}
        >
          <TabsList className="grid h-12 w-full grid-cols-2">
            <TabsTrigger value="even" className="h-10">
              <Users className="mr-2 h-4 w-4" /> {t("pos.allaRomana")}
            </TabsTrigger>
            <TabsTrigger value="items" className="h-10">
              <Banknote className="mr-2 h-4 w-4" /> {t("pos.byItem")}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="even" className="flex flex-col gap-4 pt-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">{t("pos.people")}</span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-10 w-10"
                  aria-label={t("pos.fewerPeople")}
                  disabled={busy || people <= Math.max(2, evenPaid + 1)}
                  onClick={() => setPeople((p) => p - 1)}
                >
                  <Minus className="h-4 w-4" />
                </Button>
                <span className="w-8 text-center text-lg font-semibold tabular-nums">
                  {people}
                </span>
                <Button
                  variant="outline"
                  size="icon"
                  className="h-10 w-10"
                  aria-label={t("pos.morePeople")}
                  disabled={busy}
                  onClick={() => setPeople((p) => p + 1)}
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </div>
            {evenPaid > 0 && (
              <p className="text-sm text-muted-foreground">
                {t("pos.sharesPaid", {
                  paid: evenPaid,
                  total: Math.max(people, evenPaid),
                })}
              </p>
            )}
            <Button
              size="lg"
              className="h-14 text-base"
              disabled={busy || remainingCents <= 0}
              onClick={handleEvenShare}
            >
              {t("pos.chargeShare", {
                count: sharesLeft,
                amount: formatMoney(nextShareCents / 100),
              })}
            </Button>
            <p className="text-xs text-muted-foreground">
              {t("pos.evenShareHelp")}
            </p>
          </TabsContent>

          <TabsContent
            value="items"
            className="flex min-h-0 flex-1 flex-col gap-3 pt-2"
          >
            <div className="min-h-0 flex-1 overflow-y-auto">
              <div className="flex flex-col gap-1.5">
                {items.map((i) => {
                  const paid = i.paid_by_payment_id !== null;
                  const picked = picks.get(i.id) ?? 0;
                  const checked = picked > 0;
                  return (
                    <div key={i.id} className="flex flex-col gap-1">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={paid || busy}
                          onClick={() => setPicks((p) => togglePick(p, i))}
                          className={cn(
                            "flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-md border px-3 text-left text-sm transition-colors",
                            paid
                              ? "border-transparent bg-muted text-muted-foreground line-through"
                              : checked
                                ? "border-primary bg-primary/10"
                                : "hover:bg-accent",
                          )}
                        >
                          <span
                            className={cn(
                              "flex h-5 w-5 shrink-0 items-center justify-center rounded border",
                              paid || checked
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-muted-foreground/40",
                            )}
                            aria-hidden
                          >
                            {(paid || checked) && <Check className="h-3.5 w-3.5" />}
                          </span>
                          <span className="min-w-0 flex-1 truncate">
                            {i.quantity > 1 ? `${i.quantity}× ` : ""}
                            {itemDisplayName(i, t)}
                          </span>
                          <span className="tabular-nums">
                            {formatMoney(i.unit_price * i.quantity)}
                          </span>
                        </button>
                        {!paid && i.quantity > 1 && (
                          <div
                            className="flex h-12 shrink-0 items-center rounded-md border"
                            role="group"
                            aria-label={t("pos.unitsToPayAria", { name: itemDisplayName(i, t) })}
                          >
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-12 w-11"
                              aria-label={t("pos.unitsLess")}
                              disabled={busy || picked === 0}
                              onClick={() => setPicks((p) => stepPick(p, i, -1))}
                            >
                              <Minus className="h-4 w-4" />
                            </Button>
                            <span className="min-w-12 text-center text-sm font-medium tabular-nums">
                              {picked}/{i.quantity}
                            </span>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-12 w-11"
                              aria-label={t("pos.unitsMore")}
                              disabled={busy || picked === i.quantity}
                              onClick={() => setPicks((p) => stepPick(p, i, 1))}
                            >
                              <Plus className="h-4 w-4" />
                            </Button>
                          </div>
                        )}
                        {!paid && (
                          <Button
                            variant="outline"
                            size="icon"
                            className="h-12 w-12 shrink-0"
                            aria-label={t("pos.splitItemAria", {
                            name: itemDisplayName(i, t),
                          })}
                            disabled={busy}
                            onClick={() =>
                              setSplittingItemId((cur) =>
                                cur === i.id ? null : i.id,
                              )
                            }
                          >
                            <Divide className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                      {splittingItemId === i.id && (
                        <div className="flex items-center gap-2 rounded-md border bg-muted/50 p-2">
                          <span className="px-1 text-xs text-muted-foreground">
                            {t("pos.divideBy")}
                          </span>
                          {[2, 3, 4, 5, 6].map((parts) => (
                            <Button
                              key={parts}
                              variant="outline"
                              className="h-10 w-10 p-0"
                              disabled={busy}
                              onClick={() => handleFraction(i.id, parts)}
                            >
                              {parts}
                            </Button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
            <Button
              size="lg"
              className="h-14 text-base"
              disabled={busy || selectedItems.length === 0}
              onClick={handlePaySelected}
            >
              {selectedUnits === 1
                ? t("pos.payOneItem", {
                    amount: formatMoney(selectionCents / 100),
                  })
                : t("pos.payManyItems", {
                    count: selectedUnits,
                    amount: formatMoney(selectionCents / 100),
                  })}
            </Button>
          </TabsContent>
        </Tabs>

        {payments.length > 0 && (
          <>
            <Separator />
            <div className="flex max-h-28 flex-col gap-1 overflow-y-auto text-sm">
              {payments.map((p) => (
                <div
                  key={p.id}
                  className="flex justify-between text-muted-foreground"
                >
                  <span>
                    {p.method === "online"
                      ? t("qr.pos.onlinePayment")
                      : p.kind === "even"
                        ? t("pos.allaRomanaShare")
                        : t("pos.itemsPayment")}
                  </span>
                  <span className="tabular-nums">{formatMoney(p.amount)}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
