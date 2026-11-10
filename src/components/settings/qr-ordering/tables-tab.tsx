"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { Printer, RefreshCw, Search, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { fetchTables } from "@/lib/api";
import { regenerateQrToken } from "@/lib/qr-ordering/staff-api";
import { tableQrUrl } from "@/lib/qr-ordering/helpers";
import { encodeQr, qrSvgPath } from "@/lib/qr-ordering/qr-encode";
import type { RestaurantTable } from "@/lib/database.types";
import { useT } from "@/lib/i18n/use-translation";

/** A QR as one SVG path; quiet zone included, scales to its box */
export function QrSvg({ text, label, className }: { text: string; label: string; className?: string }) {
  const { path, size } = useMemo(() => {
    const m = encodeQr(text);
    return { path: qrSvgPath(m, 4), size: m.length + 8 };
  }, [text]);
  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
      className={className}
    >
      <rect width={size} height={size} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  );
}

export function QrTablesTab({ publicUrl }: { publicUrl: string | null }) {
  const t = useT();
  const [tables, setTables] = useState<RestaurantTable[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [confirming, setConfirming] = useState<RestaurantTable | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setTables(await fetchTables());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("common.somethingWrong"));
    }
  }, [t]);
  useEffect(() => {
    void load();
  }, [load]);

  const q = search.trim().toLowerCase();
  const shown = (tables ?? []).filter((tb) => !q || tb.name.toLowerCase().includes(q));

  async function regenerate(table: RestaurantTable) {
    setBusy(true);
    try {
      const token = await regenerateQrToken(table.id);
      setTables((cur) =>
        cur?.map((tb) => (tb.id === table.id ? { ...tb, qr_token: token } : tb)) ?? cur,
      );
      toast.success(t("qr.tables.regenerated", { name: table.name }));
      setConfirming(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("qr.settings.saveFailed"));
    } finally {
      setBusy(false);
    }
  }

  if (error) {
    return (
      <Card>
        <CardContent className="flex items-center gap-3 py-5 text-sm">
          <TriangleAlert className="h-5 w-5 text-destructive" />
          <span className="flex-1">{error}</span>
          <Button variant="outline" size="sm" onClick={() => void load()}>
            {t("common.retry")}
          </Button>
        </CardContent>
      </Card>
    );
  }
  if (!tables) return <div className="h-64 animate-pulse rounded-xl bg-muted" />;

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">{t("qr.tables.intro")}</p>

      {!publicUrl && (
        <p className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-800 dark:bg-amber-950">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          {t("qr.tables.noUrl")}
        </p>
      )}

      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("qr.tables.search")}
            aria-label={t("qr.tables.search")}
            className="h-11 pl-9"
          />
        </div>
        <Button
          className="h-11"
          disabled={!publicUrl || tables.length === 0}
          onClick={() => window.print()}
        >
          <Printer className="mr-2 h-4 w-4" /> {t("qr.tables.print")}
        </Button>
      </div>

      {shown.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">{t("qr.tables.none")}</p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {shown.map((tb) => {
            const link = tableQrUrl(publicUrl, tb.qr_token);
            return (
              <Card key={tb.id} className="flex flex-col items-center gap-2 p-3">
                {link ? (
                  <QrSvg
                    text={link}
                    label={t("qr.tables.qrAria", { name: tb.name })}
                    className="aspect-square w-full max-w-40 rounded"
                  />
                ) : (
                  <div className="flex aspect-square w-full max-w-40 items-center justify-center rounded border border-dashed text-xs text-muted-foreground">
                    QR
                  </div>
                )}
                <span className="text-lg font-semibold">
                  {t("qr.tables.tableLabel", { name: tb.name })}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-10 w-full"
                  disabled={busy}
                  onClick={() => setConfirming(tb)}
                >
                  <RefreshCw className="mr-1.5 h-4 w-4" /> {t("qr.tables.regenerate")}
                </Button>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={confirming !== null} onOpenChange={(o) => !o && !busy && setConfirming(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>
              {t("qr.tables.regenerateTitle", { name: confirming?.name ?? "" })}
            </DialogTitle>
            <DialogDescription>{t("qr.tables.regenerateBody")}</DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              className="h-11"
              disabled={busy}
              onClick={() => setConfirming(null)}
            >
              {t("common.cancel")}
            </Button>
            <Button
              variant="destructive"
              className="h-11"
              disabled={busy}
              onClick={() => confirming && void regenerate(confirming)}
            >
              {t("qr.tables.regenerateConfirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {publicUrl && <QrPrintSheet tables={tables} publicUrl={publicUrl} />}
    </div>
  );
}

/**
 * What "Stampa QR" prints: every table, one card each, nothing else of the
 * app. Mounted straight under <body> and hidden on screen; the print rule
 * hides every other child of <body>, so the sidebar and page chrome never
 * reach the paper.
 */
function QrPrintSheet({ tables, publicUrl }: { tables: RestaurantTable[]; publicUrl: string }) {
  const t = useT();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;

  return createPortal(
    <div className="qr-print-sheet">
      <style>{`
        .qr-print-sheet { display: none; }
        @media print {
          @page { size: A4; margin: 12mm; }
          body > *:not(.qr-print-sheet) { display: none !important; }
          html, body { background: #fff !important; height: auto !important; overflow: visible !important; }
          .qr-print-sheet { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8mm; color: #000; }
          .qr-print-card { break-inside: avoid; display: flex; flex-direction: column; align-items: center;
            gap: 2mm; padding: 5mm; border: 0.3mm dashed #999; border-radius: 3mm; }
          .qr-print-card svg { width: 48mm; height: 48mm; }
          .qr-print-name { font-size: 16pt; font-weight: 700; }
          .qr-print-hint { font-size: 10pt; }
        }
      `}</style>
      {tables.map((tb) => {
        const link = tableQrUrl(publicUrl, tb.qr_token);
        if (!link) return null;
        return (
          <div key={tb.id} className="qr-print-card">
            <QrSvg text={link} label={t("qr.tables.qrAria", { name: tb.name })} />
            <span className="qr-print-name">{t("qr.tables.tableLabel", { name: tb.name })}</span>
            <span className="qr-print-hint">{t("qr.tables.scanHint")}</span>
          </div>
        );
      })}
    </div>,
    document.body,
  );
}
