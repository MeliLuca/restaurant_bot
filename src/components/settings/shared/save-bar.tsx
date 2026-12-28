"use client";

import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n/use-translation";

/**
 * One save for a page's draft, there only while something is unsaved. `problem`
 * says what to fix first: it takes the place of the message and blocks Save.
 * Pair it with `useUnsavedGuard`. Put it last in the page, it sticks to the
 * bottom (above the phone's tab bar).
 */
export function SaveBar({
  dirty,
  busy,
  problem = null,
  onDiscard,
  onSave,
}: {
  dirty: boolean;
  busy: boolean;
  problem?: string | null;
  onDiscard: () => void;
  onSave: () => void;
}) {
  const t = useT();
  if (!dirty) return null;

  return (
    <div className="sticky bottom-16 z-10 flex items-center gap-3 rounded-xl border bg-background p-3 shadow-lg sm:bottom-4">
      <span role="status" className="flex-1 text-sm">
        {problem || t("settingsUi.unsaved")}
      </span>
      <Button
        type="button"
        variant="outline"
        className="h-11"
        disabled={busy}
        onClick={onDiscard}
      >
        {t("common.cancel")}
      </Button>
      <Button
        type="button"
        className="h-11"
        disabled={busy || Boolean(problem)}
        onClick={onSave}
      >
        {t("common.save")}
      </Button>
    </div>
  );
}
