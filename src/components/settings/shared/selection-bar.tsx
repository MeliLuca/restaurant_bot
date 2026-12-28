"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n/use-translation";
import { cn } from "@/lib/utils";

/** Longer than a double click */
const ARM_MS = 500;

/**
 * What to do with the selected rows. Goes AFTER the list and sticks to the
 * bottom of the window, so showing it never moves a row under the pointer.
 * `count` is the whole selection; `hidden` says how many of those a search or a
 * filter keeps out of view. Keep it outside any box with its own overflow.
 */
export function SelectionBar({
  count,
  hidden = 0,
  onClear,
  children,
}: {
  count: number;
  hidden?: number;
  onClear: () => void;
  children: React.ReactNode;
}) {
  const t = useT();
  const shown = count > 0;
  // it can appear right under the pointer: the second half of a double click
  // on a row must not press one of its actions
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!shown) return;
    const timer = setTimeout(() => setArmed(true), ARM_MS);
    return () => {
      clearTimeout(timer);
      setArmed(false);
    };
  }, [shown]);
  if (!shown) return null;

  return (
    <div
      className={cn(
        "sticky bottom-16 z-10 flex flex-wrap items-center gap-2 rounded-xl border bg-background p-2 shadow-lg sm:bottom-4",
        !armed && "[&_*]:pointer-events-none",
      )}
    >
      <span role="status" className="px-1 text-sm font-medium tabular-nums">
        {t(count === 1 ? "settingsUi.selectedOne" : "settingsUi.selectedMany", { count })}
        {hidden > 0 && (
          <span className="font-normal text-muted-foreground">
            {" "}
            {t("settingsUi.selectedHidden", { count: hidden })}
          </span>
        )}
      </span>
      <Button type="button" variant="ghost" className="h-11" onClick={onClear}>
        {t("settingsUi.clearSelection")}
      </Button>
      <div className="flex flex-wrap gap-2 sm:ml-auto">{children}</div>
    </div>
  );
}
