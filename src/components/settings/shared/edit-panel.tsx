"use client";

import { useUnsavedGuard } from "@/components/settings/shared/use-unsaved-guard";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useT } from "@/lib/i18n/use-translation";

/**
 * The right side panel of a list: title, scrolling fields, Annulla and Salva at
 * the bottom. Annulla drops the changes, like in the save bar; X, Esc and a tap
 * outside ask first. Either mount it only while open or drive it with `open`.
 */
export function EditPanel({
  open = true,
  title,
  description,
  dirty,
  busy,
  problem = null,
  onClose,
  onSave,
  footer,
  children,
}: {
  open?: boolean;
  title: string;
  description?: string;
  dirty: boolean;
  busy: boolean;
  /** What to fix before saving: shown above the buttons, blocks Save */
  problem?: string | null;
  onClose: () => void;
  onSave: () => void;
  /** Extra action at the bottom of the fields, such as delete */
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  const t = useT();
  const { confirmLeave, dialog } = useUnsavedGuard(open && dirty);

  return (
    <>
      <Sheet open={open} onOpenChange={(o) => !o && !busy && confirmLeave(onClose)}>
        <SheetContent side="right">
          <form
            noValidate
            className="flex h-full flex-col"
            onSubmit={(e) => {
              e.preventDefault();
              if (!busy && dirty && !problem) onSave();
            }}
          >
            <SheetTitle className="break-words px-4 pb-3 text-lg font-semibold">
              {title}
            </SheetTitle>
            {description && (
              <p className="px-4 pb-3 text-sm text-muted-foreground">{description}</p>
            )}
            <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-4 py-1">
              {children}
              {footer && <div className="mt-auto border-t pt-4">{footer}</div>}
            </div>
            <div className="flex flex-col gap-2 border-t p-4">
              {dirty && problem && (
                <p role="status" className="text-sm text-muted-foreground">
                  {problem}
                </p>
              )}
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" className="h-11" disabled={busy} onClick={onClose}>
                  {t("common.cancel")}
                </Button>
                <Button type="submit" className="h-11" disabled={busy || !dirty || Boolean(problem)}>
                  {busy ? t("common.saving") : t("common.save")}
                </Button>
              </div>
            </div>
          </form>
        </SheetContent>
      </Sheet>
      {dialog}
    </>
  );
}
