"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useT } from "@/lib/i18n/use-translation";
import { useParkedFor, type ParkedScope } from "./parked-cards";

/** Paying a bill that still has a parked order asks first. Wrap the payment in
 * `guard`, render `dialog`. */
export function usePayGuard(scope: ParkedScope) {
  const t = useT();
  const waiting = useParkedFor(scope).length > 0;
  const [action, setAction] = useState<(() => void) | null>(null);

  const guard = (run: () => void) => {
    if (waiting) setAction(() => run);
    else run();
  };

  const dialog = (
    <Dialog open={!!action} onOpenChange={(o) => !o && setAction(null)}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{t("parked.payTitle")}</DialogTitle>
          <DialogDescription>
            {t(scope.orderId ? "parked.payDiscards" : "parked.payKeeps")}
          </DialogDescription>
        </DialogHeader>
        <div className="flex justify-end gap-3">
          <Button variant="outline" className="h-12" onClick={() => setAction(null)}>
            {t("parked.cancel")}
          </Button>
          <Button
            className="h-12"
            onClick={() => {
              const run = action;
              setAction(null);
              run?.();
            }}
          >
            {t("parked.payAnyway")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );

  return { guard, dialog };
}
