"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { errorText } from "@/lib/settings/error-text";
import { useSearchParams } from "next/navigation";
import { LinkTabs } from "@/components/settings/shared/link-tabs";
import { SettingsPage } from "@/components/settings/shared/settings-page";
import { QrGeneralTab } from "@/components/settings/qr-ordering/general-tab";
import { QrTablesTab } from "@/components/settings/qr-ordering/tables-tab";
import { QrMenuTab } from "@/components/settings/qr-ordering/menu-tab";
import { fetchQrSettings } from "@/lib/qr-ordering/staff-api";
import type { QrOrderingSettings } from "@/lib/database.types";
import { useT } from "@/lib/i18n/use-translation";
import { currentTab } from "@/lib/settings/tabs";
import { usePermission } from "@/stores/auth-store";

const TABS = ["general", "tables", "menu"] as const;

/** Impostazioni → Ordini QR: the switches, the table QRs, the online menu */
export default function QrOrderingSettingsPage() {
  // useSearchParams needs a boundary for the production build
  return (
    <Suspense fallback={<SettingsPage loading>{null}</SettingsPage>}>
      <QrOrdering />
    </Suspense>
  );
}

function QrOrdering() {
  const t = useT();
  const canManage = usePermission("manage_qr_ordering");
  const [settings, setSettings] = useState<QrOrderingSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const tab = currentTab(useSearchParams().get("tab"), TABS);

  const refresh = useCallback(async () => {
    if (!canManage) return;
    try {
      setSettings(await fetchQrSettings());
      setError(null);
    } catch (e) {
      setError(errorText(e, t, t("qr.settings.loadFailed")));
    }
  }, [canManage, t]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <SettingsPage
      loading={!settings}
      error={error}
      onRetry={() => void refresh()}
      tabs={
        <LinkTabs
          label={t("settingsLists.tabsLabel")}
          base="/settings/qr-ordering"
          current={tab}
          tabs={[
            { id: "general", label: t("qr.settings.tabGeneral") },
            { id: "tables", label: t("qr.settings.tabTables") },
            { id: "menu", label: t("qr.settings.tabMenu") },
          ]}
        />
      }
    >
      {settings && tab === "general" && (
        <QrGeneralTab settings={settings} onSaved={setSettings} />
      )}
      {settings && tab === "tables" && <QrTablesTab publicUrl={settings.public_url} />}
      {settings && tab === "menu" && <QrMenuTab />}
    </SettingsPage>
  );
}
