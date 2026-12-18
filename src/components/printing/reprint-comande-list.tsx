"use client";

// Ristampa comande (2026-12-18): the order's printed comande, newest first,
// one "Ristampa" button each. Shared by the cassa dialog and the phone sheet.

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { SentComanda } from "@/lib/api";
import { useT } from "@/lib/i18n/use-translation";

const time = new Intl.DateTimeFormat("it-IT", { hour: "2-digit", minute: "2-digit", hour12: false });

export function ReprintComandeList({
  comande,
  loading,
  busy,
  onReprint,
}: {
  comande: SentComanda[];
  loading: boolean;
  busy: boolean;
  onReprint: (jobId: string) => void;
}) {
  const t = useT();
  if (loading && comande.length === 0) {
    return <p className="py-6 text-center text-sm text-muted-foreground">{t("reprint.loading")}</p>;
  }
  if (comande.length === 0) {
    return <p className="py-6 text-center text-sm text-muted-foreground">{t("reprint.empty")}</p>;
  }
  return (
    <ul className="divide-y">
      {comande.map((c) => (
        <li key={c.id} className="flex items-center gap-3 py-2.5">
          <span className="w-12 shrink-0 font-mono text-sm tabular-nums">{time.format(new Date(c.createdAt))}</span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold">{c.printerName}</span>
            {c.label && <span className="block truncate text-xs text-muted-foreground">{c.label}</span>}
          </span>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => onReprint(c.id)} className="min-h-10 gap-1.5">
            <Printer className="h-4 w-4" />
            {t("reprint.button")}
          </Button>
        </li>
      ))}
    </ul>
  );
}
