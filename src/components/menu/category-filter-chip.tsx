"use client";

import { X } from "lucide-react";
import { useT } from "@/lib/i18n/use-translation";
import { cn } from "@/lib/utils";

/**
 * The category the list (and the search) is narrowed to, with an X to leave
 * it in one tap (user request 2026-12-11). Sits under the search field.
 */
export function CategoryFilterChip({
  name,
  onClear,
  className,
}: {
  name: string;
  onClear: () => void;
  className?: string;
}) {
  const t = useT();
  return (
    <div className={cn("flex shrink-0 items-center px-2 py-1.5", className)}>
      <button
        type="button"
        onClick={onClear}
        // keep the keyboard up while typing in the field above
        onMouseDown={(e) => e.preventDefault()}
        aria-label={t("pos.categoryFilterClear", { name })}
        className="flex min-h-10 max-w-full items-center gap-2 rounded-full border border-primary/40 bg-primary/10 py-1 pl-4 pr-2 text-left transition-colors active:bg-primary/20"
      >
        <span className="shrink-0 text-sm text-muted-foreground">
          {t("pos.categoryFilterLabel")}
        </span>
        <span className="min-w-0 truncate text-base font-semibold">{name}</span>
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-background">
          <X className="h-4 w-4" />
        </span>
      </button>
    </div>
  );
}
