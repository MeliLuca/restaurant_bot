"use client";

import { Ban, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n/use-translation";

export type OutRow = {
  key: string;
  name: string;
  reason: string;
  /** Absent for a dish blocked by an ingredient: restore the ingredient */
  restore?: () => void;
};

export function OutList({ rows, busy }: { rows: OutRow[]; busy: boolean }) {
  const t = useT();
  return (
    <ul className="divide-y">
      {rows.map((row) => (
        <li key={row.key} className="flex min-h-14 items-center gap-3 px-3 py-1">
          <Ban className="h-4 w-4 shrink-0 text-red-700" aria-hidden />
          <div className="min-w-0 flex-1">
            <div className="break-words text-sm font-medium">{row.name}</div>
            <div className="break-words text-xs text-muted-foreground">{row.reason}</div>
          </div>
          {row.restore && (
            <Button
              type="button"
              variant="outline"
              className="h-11 shrink-0"
              aria-label={t("settingsLists.restoreNamed", { name: row.name })}
              disabled={busy}
              onClick={row.restore}
            >
              <RotateCcw className="mr-1 h-4 w-4" /> {t("avail.restore")}
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}
