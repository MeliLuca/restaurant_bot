"use client";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useUnsavedGuard } from "@/components/settings/shared/use-unsaved-guard";
import { useT } from "@/lib/i18n/use-translation";

/**
 * A form in the right-hand panel, Annulla and Salva at its foot. Annulla drops
 * the draft; X, Esc and a tap outside ask first when something is unsaved.
 */
export function EditPanel({
  open,
  title,
  description,
  dirty,
  busy,
  onClose,
  onSave,
  children,
}: {
  open: boolean;
  title: string;
  description?: string;
  dirty: boolean;
  busy: boolean;
  onClose: () => void;
  onSave: () => void;
  children: React.ReactNode;
}) {
  const t = useT();
  const { confirmLeave, dialog } = useUnsavedGuard(open && dirty);

  return (
    <Sheet open={open} onOpenChange={(o) => !o && !busy && confirmLeave(onClose)}>
      <SheetContent side="right">
        <form
          noValidate
          className="flex h-full flex-col gap-3 px-5 pb-5"
          onSubmit={(e) => {
            e.preventDefault();
            onSave();
          }}
        >
          <SheetTitle className="break-words text-lg font-semibold">{title}</SheetTitle>
          {description && <p className="text-sm text-muted-foreground">{description}</p>}
          {/* the padding keeps the focus rings from being cut by the scroll box */}
          <div className="-mx-1 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-1 py-1">
            {children}
          </div>
          <div className="flex justify-end gap-2 border-t pt-3">
            <Button
              type="button"
              variant="outline"
              className="h-11"
              disabled={busy}
              onClick={onClose}
            >
              {t("common.cancel")}
            </Button>
            <Button type="submit" className="h-11 px-6" disabled={busy || !dirty}>
              {busy ? t("common.saving") : t("common.save")}
            </Button>
          </div>
        </form>
        {dialog}
      </SheetContent>
    </Sheet>
  );
}
