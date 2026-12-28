"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { Printer, PrintTemplateRow, RestaurantSettings } from "@/lib/database.types";
import { useT } from "@/lib/i18n/use-translation";
import {
  fetchPrinters,
  fetchPrintTemplates,
  fetchRestaurantSettings,
} from "@/lib/settings-api";

export type PrintData = {
  templates: PrintTemplateRow[];
  printers: Printer[];
  settings: RestaurantSettings;
};

/**
 * What every print page needs: templates, printers and the receipt details.
 * `data` is null until the first load (nothing is read while not `allowed`).
 * Only a failed first load is an `error`: a later one keeps what is on screen,
 * drafts included, and says so with a toast. `refresh` tells if it worked.
 */
export function usePrintData(allowed: boolean): {
  data: PrintData | null;
  error: string | null;
  refresh: () => Promise<boolean>;
} {
  const t = useT();
  const [data, setData] = useState<PrintData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const loaded = useRef(false);

  const refresh = useCallback(async () => {
    if (!allowed) return false;
    try {
      const [templates, printers, settings] = await Promise.all([
        fetchPrintTemplates(),
        fetchPrinters(),
        fetchRestaurantSettings(),
      ]);
      loaded.current = true;
      setData({ templates, printers, settings });
      setError(null);
      return true;
    } catch {
      if (loaded.current) toast.error(t("settingsPrint.staleData"));
      else setError(t("settingsPrint.failedLoad"));
      return false;
    }
  }, [allowed, t]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { data, error, refresh };
}
