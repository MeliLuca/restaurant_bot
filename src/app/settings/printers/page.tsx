"use client";

import { useCallback, useEffect, useState } from "react";
import { PrintersManager } from "@/components/settings/printers-manager";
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

export default function PrintersSettingsPage() {
  const t = useT();
  const canManage = usePermission("manage_printers");
  const [printers, setPrinters] = useState<Printer[]>([]);
  const [templates, setTemplates] = useState<PrintTemplateRow[]>([]);
  const [settings, setSettings] = useState<RestaurantSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!canManage) {
      setLoading(false);
      return;
    }
    try {
      const [p, tpl, s] = await Promise.all([
        fetchPrinters(),
        fetchPrintTemplates(),
        fetchRestaurantSettings(),
      ]);
      setPrinters(p);
      setTemplates(tpl);
      setSettings(s);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("settings.failedLoadPrinters"));
    } finally {
      setLoading(false);
    }
  }, [canManage, t]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <SettingsPage
      tabs={<PrintTabs />}
      loading={loading || !settings}
      error={error}
      onRetry={() => void refresh()}
    >
      {settings && (
        <PrintersManager
          printers={printers}
          templates={templates}
          settings={settings}
          onChanged={refresh}
        />
      )}
    </SettingsPage>
  );
}
