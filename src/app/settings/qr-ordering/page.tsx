"use client";

import { useCallback, useEffect, useState } from "react";
import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SettingsNav } from "@/components/settings/settings-nav";
import { QrGeneralTab } from "@/components/settings/qr-ordering/general-tab";
import { QrTablesTab } from "@/components/settings/qr-ordering/tables-tab";
import { QrMenuTab } from "@/components/settings/qr-ordering/menu-tab";
import { fetchQrSettings } from "@/lib/qr-ordering/staff-api";
import type { QrOrderingSettings } from "@/lib/database.types";
import { useT } from "@/lib/i18n/use-translation";
import { usePermission } from "@/stores/auth-store";

type QrTab = "general" | "tables" | "menu";

/** Impostazioni → Ordini QR: the switches, the table QRs, the online menu */
export default function QrOrderingSettingsPage() {
  const t = useT();
  const canManage = usePermission("manage_qr_ordering");
  const [settings, setSettings] = useState<QrOrderingSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<QrTab>("general");

  const refresh = useCallback(async () => {
    if (!canManage) return;
    try {
      setSettings(await fetchQrSettings());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("qr.settings.loadFailed"));
    }
  }, [canManage, t]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6 p-4 sm:p-6">
      <h1 className="text-2xl font-bold">{t("settings.title")}</h1>
      <SettingsNav />

      {!canManage ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            {t("qr.settings.noPermission")}
          </CardContent>
        </Card>
      ) : error ? (
        <Card>
          <CardContent className="flex items-center gap-3 py-5 text-sm">
            <TriangleAlert className="h-5 w-5 text-destructive" />
            <span className="flex-1">{error}</span>
            <Button variant="outline" size="sm" onClick={() => void refresh()}>
              {t("common.retry")}
            </Button>
          </CardContent>
        </Card>
      ) : !settings ? (
        <div className="h-64 animate-pulse rounded-xl bg-muted" />
      ) : (
        <Tabs value={tab} onValueChange={(v) => setTab(v as QrTab)}>
          <TabsList className="h-11 w-full justify-start sm:w-auto">
            <TabsTrigger value="general" className="h-9 flex-1 px-4 sm:flex-none">
              {t("qr.settings.tabGeneral")}
            </TabsTrigger>
            <TabsTrigger value="tables" className="h-9 flex-1 px-4 sm:flex-none">
              {t("qr.settings.tabTables")}
            </TabsTrigger>
            <TabsTrigger value="menu" className="h-9 flex-1 px-4 sm:flex-none">
              {t("qr.settings.tabMenu")}
            </TabsTrigger>
          </TabsList>
          <TabsContent value="general" className="mt-4">
            <QrGeneralTab settings={settings} onSaved={setSettings} />
          </TabsContent>
          <TabsContent value="tables" className="mt-4">
            <QrTablesTab publicUrl={settings.public_url} />
          </TabsContent>
          <TabsContent value="menu" className="mt-4">
            <QrMenuTab />
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
