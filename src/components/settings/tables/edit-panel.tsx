"use client";

import { useUnsavedGuard } from "@/components/settings/shared/use-unsaved-guard";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useT } from "@/lib/i18n/use-translation";

/**
 * The right side panel of a list: title, scrolling fields, Annulla and Salva at
 * the bottom. Closing it any way (X, Esc, outside, Annulla) with changes asks
 * first. Mount it only while open, so its fields start from the saved values.
 */
export function EditPanel({
  title,
  dirty,
  busy,
  problem = null,
  onClose,
  onSave,
  footer,
  children,
}: {
  title: string;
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
  const { confirmLeave, dialog } = useUnsavedGuard(dirty);
  const close = () => {
    if (!busy) confirmLeave(onClose);
  };

  return (
    <>
      <Sheet open onOpenChange={(o) => !o && close()}>
        <SheetContent side="right">
          <form
            className="flex h-full flex-col"
            onSubmit={(e) => {
              e.preventDefault();
              if (!busy && dirty && !problem) onSave();
            }}
          >
            <SheetTitle className="break-words px-4 pb-3 pr-14 text-lg font-semibold">
              {title}
            </SheetTitle>
            <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-4 pb-4">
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
                <Button type="button" variant="outline" className="h-11" disabled={busy} onClick={close}>
                  {t("common.cancel")}
                </Button>
                <Button type="submit" className="h-11" disabled={busy || !dirty || Boolean(problem)}>
                  {t("common.save")}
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
