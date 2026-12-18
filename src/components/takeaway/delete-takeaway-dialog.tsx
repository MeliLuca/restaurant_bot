"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cancelTakeawayOrder, type OpenOrder } from "@/lib/api";
import { formatMoney } from "@/lib/constants";
import { useT } from "@/lib/i18n/use-translation";
import { takeawayLabel } from "@/lib/takeaway/label";
import { useTicketStore } from "@/stores/ticket-store";

interface DeleteTakeawayDialogProps {
  /** The bill to delete, read fresh when asked; null keeps the dialog closed */
  target: OpenOrder | null;
  /** Unsent dishes are waiting on this bill and go with it */
  hasParked: boolean;
  onClose: () => void;
  onDeleted: () => Promise<void>;
}

/** PROVVISORIO — confirm before deleting one open take-away for good */
export function DeleteTakeawayDialog({
  target,
  hasParked,
  onClose,
  onDeleted,
}: DeleteTakeawayDialogProps) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const name = target ? takeawayLabel(target.order) : "";
  const paid = target?.payments.reduce((s, p) => s + p.amount, 0) ?? 0;

  async function confirm() {
    if (!target) return;
    const { id } = target.order;
    setBusy(true);
    try {
      await cancelTakeawayOrder(id);
      toast.success(t("cassa.header.deleteTakeawayDone", { name }));
      // deleted with the bill: unsent dishes must not be stashed and parked,
      // and the cassa must not stay on a bill that is gone
      const ticket = useTicketStore.getState();
      const isCurrent =
        ticket.mode === "takeaway" && ticket.takeawayOrderId === id;
      ticket.dropTargets(`ta:${id}`);
      if (isCurrent) ticket.clearTicket();
      onClose();
      await onDeleted();
    } catch (e) {
      toast.error(
        e instanceof Error ? e.message : t("cassa.header.deleteFailed"),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {t("cassa.header.deleteTakeawayTitle", { name })}
          </DialogTitle>
          <DialogDescription>
            {t("cassa.header.deleteTakeawayBody", {
              total: formatMoney(target?.order.total ?? 0),
            })}
          </DialogDescription>
        </DialogHeader>
        {hasParked && (
          <p className="text-sm font-medium text-orange-600 dark:text-orange-400">
            {t("parked.deleteAlso")}
          </p>
        )}
        {paid > 0 && (
          <p className="rounded-md bg-amber-100 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
            {t("cassa.header.deletePaidWarning", { amount: formatMoney(paid) })}
          </p>
        )}
        <div className="flex justify-end gap-3">
          <Button
            variant="outline"
            className="h-12"
            disabled={busy}
            onClick={onClose}
          >
            {t("cassa.header.deleteCancel")}
          </Button>
          <Button
            variant="destructive"
            className="h-12"
            disabled={busy}
            onClick={() => void confirm()}
          >
            <Trash2 className="mr-2 h-4 w-4" />{" "}
            {t("cassa.header.deleteTakeawayConfirm")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
