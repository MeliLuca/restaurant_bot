"use client";

import { useRef, useState } from "react";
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
 * The template was changed or deleted by another device after this page read
 * it: nothing was written. Staying keeps the draft, to copy the texts by hand;
 * the other way out loses it and says so.
 */
export function ConflictDialog({
  reason,
  onStay,
  onReload,
  onLeave,
}: {
  /** null = closed */
  reason: "changed" | "deleted" | null;
  onStay: () => void;
  onReload: () => Promise<unknown>;
  onLeave: () => void;
}) {
  const t = useT();
  const stay = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState(false);
  // keep the words through the close animation
  const last = useRef<"changed" | "deleted">("changed");
  if (reason) last.current = reason;
  const deleted = last.current === "deleted";

  async function reload() {
    setBusy(true);
    try {
      await onReload();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={reason !== null} onOpenChange={(o) => !o && !busy && onStay()}>
      <DialogContent
        className="max-w-md"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          stay.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle className="pr-6 leading-snug">
            {t(deleted ? "settingsPrint.deletedTitle" : "settingsPrint.changedTitle")}
          </DialogTitle>
          <DialogDescription>
            {t(deleted ? "settingsPrint.deletedBody" : "settingsPrint.changedBody")}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2 sm:space-x-0">
          <Button
            type="button"
            variant="outline"
            className="h-11"
            disabled={busy}
            onClick={() => (deleted ? onLeave() : void reload())}
          >
            {t(deleted ? "settingsPrint.backToTemplates" : "settingsPrint.reload")}
          </Button>
          <Button ref={stay} type="button" className="h-11" disabled={busy} onClick={onStay}>
            {t("settingsPrint.stayHere")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
