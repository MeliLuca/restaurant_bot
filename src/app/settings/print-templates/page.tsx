"use client";

import { useCallback, useEffect, useState } from "react";
import { PrintTemplatesLibrary } from "@/components/settings/print-templates-library";
import { PrintTabs } from "@/components/settings/print-tabs";
import { SettingsPage } from "@/components/settings/shared/settings-page";
import {
  fetchPrinters,
  fetchPrintTemplates,
  fetchRestaurantSettings,
} from "@/lib/settings-api";
import type {
  Printer,
  PrintTemplateRow,
  RestaurantSettings,
} from "@/lib/database.types";
import { useT } from "@/lib/i18n/use-translation";
import { usePermission } from "@/stores/auth-store";

export default function PrintTemplatesPage() {
  const t = useT();
  const canManage = usePermission("manage_printers");
  const [templates, setTemplates] = useState<PrintTemplateRow[]>([]);
  const [printers, setPrinters] = useState<Printer[]>([]);
  const [settings, setSettings] = useState<RestaurantSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!canManage) {
      setLoading(false);
      return;
    }
    try {
      const [tpl, p, s] = await Promise.all([
        fetchPrintTemplates(),
        fetchPrinters(),
        fetchRestaurantSettings(),
      ]);
      setTemplates(tpl);
      setPrinters(p);
      setSettings(s);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("printTemplates.failedLoad"));
    } finally {
      setLoading(false);
    }
  }, [canManage, t]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <SettingsPage
      width="wide"
      tabs={<PrintTabs />}
      loading={loading || !settings}
      error={error}
      onRetry={() => void refresh()}
    >
      {settings && (
        <PrintTemplatesLibrary
          templates={templates}
          printers={printers}
          company={settings}
          onChanged={refresh}
        />
      )}
    </SettingsPage>
  );
}
