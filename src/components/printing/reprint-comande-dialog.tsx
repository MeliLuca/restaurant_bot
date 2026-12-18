"use client";

// Ristampa comande (2026-12-18), cassa: the ⋯ menu opens this dialog with the
// order's printed comande; each one reprints as it was, under RISTAMPA.

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useReprint } from "@/hooks/use-reprint";
import { useT } from "@/lib/i18n/use-translation";
import { ReprintComandeList } from "./reprint-comande-list";

export function ReprintComandeDialog({
  orderId,
  open,
  onOpenChange,
}: {
  orderId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useT();
  const { comande, loading, busy, reprintJob } = useReprint(orderId, { enabled: open });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t("reprint.title")}</DialogTitle>
          <DialogDescription>{t("reprint.description")}</DialogDescription>
        </DialogHeader>
        <div className="max-h-[60vh] overflow-y-auto">
          <ReprintComandeList comande={comande} loading={loading} busy={busy} onReprint={(id) => void reprintJob(id)} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
