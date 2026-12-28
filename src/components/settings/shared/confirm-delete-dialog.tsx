"use client";

import { useRef } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useT } from "@/lib/i18n/use-translation";

/**
 * Asks before a delete: one stray tap on an X used to wipe an ingredient and
 * every dish link with it (cascade), no way back.
 *
 * Name the thing in both texts ("Elimina tavolo 12") and put what else goes
 * with it in `children`. Closes itself once the confirmed action settles, so
 * `onConfirm` reports its own errors.
 */
export function ConfirmDeleteDialog({
  open,
  title,
  confirmLabel,
  busy,
  onClose,
  onConfirm,
  children,
}: {
  open: boolean;
  title: string;
  confirmLabel: string;
  busy: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
  children?: React.ReactNode;
}) {
  const t = useT();
  const cancel = useRef<HTMLButtonElement>(null);
  // Callers clear the item to close, and its name goes with it: keep the last
  // texts through the close animation, else the title flashes “”
  const last = useRef({ title, confirmLabel, children });
  if (open) last.current = { title, confirmLabel, children };
  const shown = last.current;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent
        className="max-w-sm"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          cancel.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle className="break-words pr-6 leading-snug">{shown.title}</DialogTitle>
        </DialogHeader>
        {shown.children}
        <DialogDescription>{t("settingsUi.irreversible")}</DialogDescription>
        <DialogFooter className="gap-2 sm:space-x-0">
          <Button
            ref={cancel}
            type="button"
            variant="outline"
            className="h-11"
            disabled={busy}
            onClick={onClose}
          >
            {t("common.cancel")}
          </Button>
          <Button
            type="button"
            variant="destructive"
            className="h-auto min-h-11 min-w-0 whitespace-normal break-words"
            disabled={busy}
            onClick={async () => {
              await onConfirm();
              onClose();
            }}
          >
            {shown.confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
