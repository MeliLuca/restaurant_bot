"use client";

import { Globe, QrCode } from "lucide-react";
import { useT } from "@/lib/i18n/use-translation";
import { cn } from "@/lib/utils";

/** The small mark on a bill line the guests ordered from the table QR */
export function QrLineIcon({ className }: { className?: string }) {
  const t = useT();
  const label = t("qr.pos.fromQr");
  return (
    <span title={label} className={cn("inline-flex shrink-0 text-sky-600", className)}>
      <QrCode aria-hidden className="h-3.5 w-3.5" />
      <span className="sr-only">{label}</span>
    </span>
  );
}

/** "Pagato online €X": guests paid (part of) this bill from their phone */
export function PaidOnlineBadge({ amount, className }: { amount?: string; className?: string }) {
  const t = useT();
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
        className,
      )}
    >
      <Globe aria-hidden className="h-3 w-3 shrink-0" />
      {amount ? t("qr.pos.paidOnlineAmount", { amount }) : t("qr.pos.paidOnline")}
    </span>
  );
}
