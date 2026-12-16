"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { DUPLICATE_NAME, renameTakeawayOrder } from "@/lib/takeaway/api";
import { useT } from "@/lib/i18n/use-translation";
import { useTicketStore } from "@/stores/ticket-store";
import type { OrderTarget } from "./order-screen";

export interface TakeawayNameDraft {
  value: string;
  setValue: (v: string) => void;
  /** Writes the name if it changed; false when it could not (already told) */
  commit: () => Promise<boolean>;
}

/**
 * The customer name as edited at "Rivedi". Lives in the order screen, not in
 * the sheet, so closing the sheet to add one more dish keeps what was typed.
 *
 * Committed right before the round is sent: the kitchen slip reads the name
 * from the order row, so it has to be there before the print, not after.
 */
export function useTakeawayNameDraft(
  target: OrderTarget,
): TakeawayNameDraft | null {
  const t = useT();
  const takeaway = target.kind === "takeaway" ? target : null;
  const saved = takeaway?.name ?? "";
  const [value, setValue] = useState(saved);
  // a rename landed (or another screen's) — follow it
  useEffect(() => setValue(saved), [saved]);

  if (!takeaway) return null;

  async function commit(): Promise<boolean> {
    if (!takeaway) return true;
    const next = value.trim();
    if (next === saved.trim()) return true;
    try {
      await renameTakeawayOrder(takeaway.rootOrderId, next);
      // the ticket now, not after a re-render: the send that follows in the
      // same tap labels its toast from the store (same draft key, lines kept)
      useTicketStore.getState().setTakeaway(takeaway.orderId, next);
      takeaway.onRenamed?.(next);
      return true;
    } catch (e) {
      const message = e instanceof Error ? e.message : "";
      toast.error(
        message === DUPLICATE_NAME
          ? t("takeaway.nameTakenShort", { name: next })
          : message || t("pos.couldNotSend"),
      );
      return false;
    }
  }

  return { value, setValue, commit };
}

/** The name box at the top of the review sheet, take-away only */
export function TakeawayNameField({ draft }: { draft: TakeawayNameDraft }) {
  const t = useT();
  return (
    <label className="flex shrink-0 flex-col gap-1 border-b bg-card p-3">
      <span className="text-sm font-medium">{t("takeaway.customerName")}</span>
      <Input
        value={draft.value}
        onChange={(e) => draft.setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
        placeholder={t("takeaway.nameOptional")}
        autoComplete="off"
        enterKeyHint="done"
        className="h-12 text-base"
      />
    </label>
  );
}
