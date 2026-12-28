"use client";

import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n/use-translation";

/**
 * What to do with the selected rows. `count` is the whole selection, rows
 * hidden by a filter included. Sticks to the top of the page while scrolling:
 * keep it outside any box with its own overflow.
 */
export function SelectionBar({
  count,
  onClear,
  children,
}: {
  count: number;
  onClear: () => void;
  children: React.ReactNode;
}) {
  const t = useT();
  if (count === 0) return null;

  return (
    <div className="sticky top-2 z-10 flex flex-wrap items-center gap-2 rounded-lg border bg-background p-2 shadow-md">
      <span aria-live="polite" className="px-1 text-sm font-medium tabular-nums">
        {t(count === 1 ? "settingsUi.selectedOne" : "settingsUi.selectedMany", { count })}
      </span>
      <Button type="button" variant="ghost" className="h-11" onClick={onClear}>
        {t("settingsUi.clearSelection")}
      </Button>
      <div className="flex flex-wrap gap-2 sm:ml-auto">{children}</div>
    </div>
  );
}
