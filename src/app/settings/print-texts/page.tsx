"use client";

import { useCallback, useEffect, useState } from "react";
import { PrintTextsEditor } from "@/components/settings/print-texts-editor";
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

export default function PrintTextsPage() {
  const t = useT();
  const canManage = usePermission("manage_printers");
  const canEditTexts = usePermission("edit_print_texts");
  const allowed = canEditTexts || canManage;
  const [templates, setTemplates] = useState<PrintTemplateRow[]>([]);
  const [printers, setPrinters] = useState<Printer[]>([]);
  const [settings, setSettings] = useState<RestaurantSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!allowed) {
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
      setError(e instanceof Error ? e.message : t("printTexts.failedLoad"));
    } finally {
      setLoading(false);
    }
  }, [allowed, t]);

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
        <PrintTextsEditor
          templates={templates}
          printers={printers}
          company={settings}
          canManageTemplates={canManage}
          onSaved={refresh}
        />
      )}
    </SettingsPage>
  );
}
