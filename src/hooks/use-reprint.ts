"use client";

// Ristampa comande (2026-12-18): the printed comande of one order and the two
// reprint actions, shared by the cassa dialog and the phone sheet.

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  listSentComande,
  reprintComanda,
  reprintOrderItems,
  type PrintJobResult,
  type SentComanda,
} from "@/lib/api";
import { useT } from "@/lib/i18n/use-translation";

export function useReprint(orderId: string | null, opts: { enabled?: boolean } = {}) {
  const t = useT();
  const enabled = opts.enabled ?? true;
  const [comande, setComande] = useState<SentComanda[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(() => {
    if (!orderId) return setComande([]);
    setLoading(true);
    listSentComande(orderId)
      .then(setComande)
      .catch((e) => toast.error(e instanceof Error ? e.message : t("reprint.failed")))
      .finally(() => setLoading(false));
  }, [orderId, t]);

  useEffect(() => {
    if (enabled) reload();
  }, [enabled, reload]);

  /** One toast for the whole reprint: printed, queued or failed */
  const report = useCallback(
    (jobs: PrintJobResult[]) => {
      const names = (list: PrintJobResult[]) => list.map((j) => j.printerName).join(", ");
      const held = jobs.filter((j) => j.held);
      const failed = jobs.filter((j) => !j.ok && !j.held);
      const ok = jobs.filter((j) => j.ok);
      if (failed.length) toast.error(`${t("reprint.failed")}: ${failed.map((j) => j.error ?? j.printerName).join(", ")}`);
      if (held.length) toast.warning(t("reprint.held", { printers: names(held) }));
      if (ok.length) toast.success(t("reprint.done", { printers: names(ok) }));
      if (jobs.length === 0) toast.error(t("reprint.failed"));
      return failed.length === 0 && jobs.length > 0;
    },
    [t],
  );

  const run = useCallback(
    async (call: () => Promise<PrintJobResult[]>) => {
      setBusy(true);
      try {
        return report(await call());
      } catch (e) {
        toast.error(e instanceof Error ? e.message : t("reprint.failed"));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [report, t],
  );

  const reprintJob = useCallback(
    (jobId: string) => (orderId ? run(() => reprintComanda(orderId, jobId)) : Promise.resolve(false)),
    [orderId, run],
  );
  const reprintItems = useCallback(
    (ids: string[]) => (orderId && ids.length ? run(() => reprintOrderItems(orderId, ids)) : Promise.resolve(false)),
    [orderId, run],
  );

  return { comande, loading, busy, reload, reprintJob, reprintItems };
}
