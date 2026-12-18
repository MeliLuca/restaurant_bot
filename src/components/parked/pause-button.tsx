"use client";

import { Pause } from "lucide-react";
import { useT } from "@/lib/i18n/use-translation";
import { cn } from "@/lib/utils";

/** "Pausa": outlined orange, next to the send button */
export function PauseButton({
  onClick,
  disabled,
  className,
}: {
  onClick: () => void;
  disabled?: boolean;
  className?: string;
}) {
  const t = useT();
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "flex shrink-0 items-center justify-center gap-1.5 rounded-xl border-2 border-orange-500 px-4 text-base font-semibold text-orange-600 hover:bg-orange-500/10 active:bg-orange-500/20 disabled:opacity-50 dark:text-orange-400",
        className,
      )}
    >
      <Pause className="h-5 w-5" />
      {t("parked.button")}
    </button>
  );
}
