"use client";

import { useState } from "react";
import { tillErrorText } from "@/lib/qr-ordering/helpers";
import { toast } from "sonner";
import {
  checkoutOrder,
  printPreReceipt,
  printProductionSlips,
  printReceipt,
  sendTakeawayToKitchen,
  sendToKitchen,
  setSentItemPrice,
  setSentItemQuantity,
  type OpenOrder,
  type PrintJobResult,
  type SentRound,
} from "@/lib/api";
import { warnOnSlipFailures } from "@/components/printing/print-warnings";
import { useParkActions } from "@/hooks/use-park-actions";
import { deviceId } from "@/lib/parked/device-id";
import { parkedSync } from "@/lib/parked/instance";
import { keyOfParked, type ParkedOrder } from "@/lib/parked/rules";
import { useParkedOrders, useParkedStore } from "@/stores/parked-store";
import { formatMoney } from "@/lib/constants";
import { fetchLinkedOpenBills, type LinkedBill } from "@/lib/floor/links";
import { useT } from "@/lib/i18n/use-translation";
import { useAuthStore } from "@/stores/auth-store";
import {
  targetKey,
  useDraftCovers,
  useTicketStore,
  type TicketMode,
} from "@/stores/ticket-store";

/**
 * What a checkout did, so each UI can choose its own follow-up. The hook
 * deliberately does not own the post-checkout prompt: the desktop panel opens
 * a Dialog, the phone opens a bottom sheet.
 */
export type CheckoutOutcome =
  | { kind: "failed" }
  | { kind: "nothing-to-checkout" }
  | { kind: "table-freed"; tableId: string; tableName: string }
  | { kind: "paid"; label: string; mode: TicketMode };

interface OrderActions {
  busy: boolean;
  hasTarget: boolean;
  targetLabel: string | null;
  /** Guests on this check: the order's count, or the answer given for a check
   * that has no order yet. Null means nobody has been asked. */
  covers: number | null;
  /** A dine-in target whose guest count is still unknown. The UI must ask
   * before it can send — see the guard in sendPendingLines. */
  needsCovers: boolean;
  send: () => Promise<boolean>;
  /** Pausa: true when parked (the caller then leaves the screen) */
  pause: () => Promise<boolean>;
  /** The parked order of the current target, if any */
  parked: ParkedOrder | null;
  checkout: () => Promise<CheckoutOutcome>;
  /** Open bills on tables linked to this one — asked right before paying, so
   * the UI can warn. Empty for take-aways, unlinked tables, or on error. */
  linkedOpenBills: () => Promise<LinkedBill[]>;
  amendSentItem: (orderItemId: string, quantity: number) => Promise<void>;
  setSentPrice: (
    orderItemId: string,
    unitPrice: number,
    name: string,
  ) => Promise<void>;
  preReceipt: () => Promise<void>;
  /** Exposed because the phone prints a pre-receipt from its own bill screen */
  warnOnPrintFailure: (jobs: PromiseSettledResult<PrintJobResult[]>) => void;
}

/**
 * The order flow — send, checkout, amend, price override, pre-receipt —
 * shared by the desktop ticket panel and the phone UI.
 *
 * Shared rather than duplicated because the ordering here is load-bearing and
 * silent when wrong. In particular `checkout` flushes still-pending lines onto
 * the bill *before* charging: a second implementation that got that backwards
 * would drop a last-second round from the bill without any visible error.
 *
 * Reads the ticket-store singleton directly, so nothing needs prop threading.
 */
export function useOrderActions({
  openOrder,
  openOrderLoaded = true,
  onOrderChanged,
}: {
  openOrder: OpenOrder | null;
  /** False while `openOrder` is still being fetched for the current target
   * (useOpenOrder's `loaded`); screens that already hold the order omit it */
  openOrderLoaded?: boolean;
  onOrderChanged: () => Promise<void>;
}): OrderActions {
  const t = useT();
  const userId = useAuthStore((s) => s.user?.id ?? null);
  const mode = useTicketStore((s) => s.mode);
  const tableId = useTicketStore((s) => s.tableId);
  const tableName = useTicketStore((s) => s.tableName);
  const subtable = useTicketStore((s) => s.subtable);
  const takeawayOrderId = useTicketStore((s) => s.takeawayOrderId);
  const takeawayName = useTicketStore((s) => s.takeawayName);
  const lines = useTicketStore((s) => s.lines);
  const draftCovers = useDraftCovers();
  const setTakeaway = useTicketStore((s) => s.setTakeaway);
  const clearLines = useTicketStore((s) => s.clearLines);
  const dropDraftCovers = useTicketStore((s) => s.dropDraftCovers);
  const clearTicket = useTicketStore((s) => s.clearTicket);

  const [busy, setBusy] = useState(false);
  const key = useTicketStore(targetKey);
  const { rows: parkedRows, loaded: parkedLoaded } = useParkedOrders();
  const parked = parkedRows.find((r) => keyOfParked(r) === key) ?? null;
  const { pause: park } = useParkActions();

  async function pause(): Promise<boolean> {
    setBusy(true);
    try {
      return await park();
    } finally {
      setBusy(false);
    }
  }

  /** Before lines go to the kitchen: false if another device took them */
  async function takeLines(): Promise<boolean> {
    if (!key || (await parkedSync.take(key))) return true;
    toast.error(t("parked.notSent"));
    return false;
  }

  // a take-away may be nameless (named at "Rivedi", or never): its order id
  // is target enough
  const hasTarget =
    mode === "table" ? !!tableId : !!takeawayOrderId || !!takeawayName;
  // the order's own count wins; the draft answer covers a check not created yet
  const covers = openOrder?.order.covers ?? draftCovers;
  // Only the table's first order asks — once any order exists (even a
  // drinks-only one that skipped the cover charge), adding another round
  // never re-prompts, per house rule. And only once the order has loaded: a
  // null openOrder mid-fetch is "don't know yet", and asking then re-prompted
  // every time the waiter came back to an already open table.
  // a parked order about to be resumed here brings its covers with it
  const claimed = useTicketStore((s) => (key ? !!s.claims[key] : false));
  const bringsCovers =
    !!parked &&
    !claimed &&
    parked.covers != null &&
    (!parked.claimed_by || parked.claimed_by === deviceId());
  const needsCovers =
    mode === "table" &&
    hasTarget &&
    openOrderLoaded &&
    // while only looking at a parked order, it already answered; with dishes
    // of our own on the ticket the send will need the count, so ask
    parkedLoaded &&
    !(parked && lines.length === 0) &&
    !bringsCovers &&
    !openOrder &&
    covers == null;
  const targetLabel =
    mode === "table"
      ? subtable
        ? `${tableName}/${subtable}`
        : tableName
      : takeawayName || t("takeaway.unnamedShort");

  // Printing is best-effort: the order is already saved, so a dead printer
  // warns instead of failing the send.
  function warnOnPrintFailure(jobs: PromiseSettledResult<PrintJobResult[]>) {
    if (jobs.status === "rejected") {
      toast.warning(
        jobs.reason instanceof Error
          ? jobs.reason.message
          : t("pos.printingFailed"),
      );
      return;
    }
    warnOnSlipFailures(jobs.value, t);
  }

  async function printRound(round: SentRound) {
    const [jobs] = await Promise.allSettled([
      printProductionSlips(round.orderId, round.newItemIds),
    ]);
    warnOnPrintFailure(jobs);
  }

  /** What is on the ticket once `take` has run: a park or a resume queued
   * ahead of it changes the lines, and this render's copy would be stale */
  function freshLines() {
    const state = useTicketStore.getState();
    return targetKey(state) === key ? state.lines : [];
  }

  async function sendPendingLines(toSend: typeof lines): Promise<SentRound> {
    if (mode === "table") {
      // The one place a dine-in order comes into existence, so the one place
      // worth guarding: without a guest count the check would open with no
      // cover charge and nothing on the bill to show it was skipped. Both UIs
      // ask before getting here; this is the backstop that makes a missed
      // prompt a visible error rather than silently lost revenue.
      if (!openOrder && covers == null) throw new Error(t("pos.coversAsk"));
      return sendToKitchen(tableId!, toSend, subtable, userId, covers);
    }
    // from the store, not this render: the phone may have just named the
    // take-away at "Rivedi", in the same tap as this send
    const name = useTicketStore.getState().takeawayName ?? "";
    const round = await sendTakeawayToKitchen(
      takeawayOrderId,
      name,
      toSend,
      userId,
    );
    // binds the freshly created order id so the next send appends to it
    setTakeaway(round.orderId, name);
    return round;
  }

  async function send(): Promise<boolean> {
    if (!hasTarget) return false;
    setBusy(true);
    let sent = false;
    try {
      if (!(await takeLines())) return false;
      const toSend = freshLines();
      if (toSend.length === 0) return false;
      const round = await sendPendingLines(toSend);
      sent = true;
      clearLines();
      await onOrderChanged();
      // Only now: until the refetch lands there is no order on screen, and
      // the draft is what keeps the covers prompt from re-opening meanwhile.
      dropDraftCovers();
      const label =
        mode === "table"
          ? targetLabel
          : useTicketStore.getState().takeawayName ||
            t("takeaway.unnamedShort");
      toast.success(t("pos.orderSent", { label: label ?? "" }));
      await printRound(round);
      return true;
    } catch (e) {
      // still ours and unsent: put the row back so a dead phone keeps it
      if (!sent && key) {
        parkedSync.done(key);
        void parkedSync.checkpoint([key]).catch(() => {});
      }
      toast.error(e instanceof Error ? e.message : t("pos.couldNotSend"));
      return false;
    } finally {
      if (key) parkedSync.done(key);
      setBusy(false);
    }
  }

  async function checkout(): Promise<CheckoutOutcome> {
    if (!hasTarget) return { kind: "failed" };
    setBusy(true);
    try {
      // anything still pending goes on the bill before payment
      let orderId = openOrder?.order.id ?? null;
      let round: SentRound | null = null;
      if (lines.length > 0) {
        if (!(await takeLines())) return { kind: "failed" };
        // parked in the meantime: charging now would leave them off the bill
        const toSend = freshLines();
        if (toSend.length === 0) return { kind: "failed" };
        round = await sendPendingLines(toSend);
        orderId = round.orderId;
        clearLines();
      }
      if (!orderId) {
        toast.error(t("pos.nothingToCheckout"));
        return { kind: "nothing-to-checkout" };
      }
      const tableClosed = await checkoutOrder(
        orderId,
        mode === "table" ? tableId : null,
      );
      const closedLabel = targetLabel;
      const closedTableId = tableId;
      const closedTableName = tableName ?? "";
      // before clearTicket moves the target away, or the answer would be
      // waiting for the next party at this table instead of asking them
      dropDraftCovers();
      clearTicket();
      await onOrderChanged();
      // a parked order keeps the table: no dirty/available question
      await useParkedStore.getState().refresh();
      const held = useParkedStore
        .getState()
        .rows.some((r) => r.table_id === closedTableId);

      let outcome: CheckoutOutcome;
      if (mode === "table" && tableClosed && closedTableId && !held) {
        // Whole table is free — the caller asks dirty vs. available.
        outcome = {
          kind: "table-freed",
          tableId: closedTableId,
          tableName: closedTableName,
        };
      } else {
        toast.success(
          mode === "takeaway"
            ? t("pos.takeawayPaid", { label: closedLabel ?? "" })
            : t("pos.splitPaidOthersOpen", { label: closedLabel ?? "" }),
        );
        outcome = { kind: "paid", label: closedLabel ?? "", mode };
      }

      // last-second items still reach the kitchen, then the bill prints
      if (round) await printRound(round);
      const [receipt] = await Promise.allSettled([printReceipt(orderId)]);
      warnOnPrintFailure(receipt);
      return outcome;
    } catch (e) {
      toast.error(tillErrorText(e, t, "pos.checkoutFailed"));
      return { kind: "failed" };
    } finally {
      if (key) parkedSync.done(key);
      setBusy(false);
    }
  }

  async function linkedOpenBills(): Promise<LinkedBill[]> {
    if (mode !== "table" || !tableId) return [];
    try {
      return await fetchLinkedOpenBills(
        { tableId, subtable },
        openOrder?.order.id ?? null,
      );
    } catch {
      // the warning is advisory — never let it block a payment
      return [];
    }
  }

  async function amendSentItem(orderItemId: string, quantity: number) {
    if (!openOrder) return;
    setBusy(true);
    try {
      await setSentItemQuantity(openOrder.order.id, orderItemId, quantity);
      await onOrderChanged();
      if (quantity <= 0) toast.success(t("pos.itemRemoved"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("pos.couldNotUpdateOrder"));
    } finally {
      setBusy(false);
    }
  }

  /** Manual price override — current order only, never the menu. */
  async function setSentPrice(
    orderItemId: string,
    unitPrice: number,
    name: string,
  ) {
    if (!openOrder) return;
    setBusy(true);
    try {
      await setSentItemPrice(openOrder.order.id, orderItemId, unitPrice);
      await onOrderChanged();
      toast.success(
        t("pos.priceNow", { name, price: formatMoney(unitPrice) }),
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("pos.couldNotUpdatePrice"));
    } finally {
      setBusy(false);
    }
  }

  /** Courtesy bill: print only — no payment, no order/table state change. */
  async function preReceipt() {
    if (!openOrder) return;
    setBusy(true);
    try {
      const [jobs] = await Promise.allSettled([
        printPreReceipt(openOrder.order.id),
      ]);
      warnOnPrintFailure(jobs);
      if (jobs.status === "fulfilled" && jobs.value.length === 0) {
        // every CASSA printer is switched off in Settings
        toast.info(t("pos.noActiveCassa"));
      } else if (jobs.status === "fulfilled" && jobs.value.every((j) => j.ok)) {
        toast.success(t("pos.preReceiptPrinted"));
      }
    } finally {
      setBusy(false);
    }
  }

  return {
    busy,
    hasTarget,
    targetLabel,
    covers,
    needsCovers,
    send,
    pause,
    parked,
    checkout,
    linkedOpenBills,
    amendSentItem,
    setSentPrice,
    preReceipt,
    warnOnPrintFailure,
  };
}
