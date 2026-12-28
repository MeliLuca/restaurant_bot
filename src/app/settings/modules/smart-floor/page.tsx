"use client";

import { useCallback } from "react";
import { ModulesBackLink } from "@/components/settings/modules/back-link";
import { SettingsPage } from "@/components/settings/shared/settings-page";
import { SmartFloorModule } from "@/components/settings/smart-floor-module";
import { fetchCategories } from "@/lib/api";
import { useT } from "@/lib/i18n/use-translation";
import { fetchTableTags } from "@/lib/settings-api";
import { useSettingsData } from "@/lib/settings/use-settings-data";
import { usePermission } from "@/stores/auth-store";
import { useSmartFloor, useSmartFloorStore } from "@/stores/smart-floor-store";

async function load() {
  const [tags, categories] = await Promise.all([fetchTableTags(), fetchCategories()]);
  return { tags, categories };
}

export default function SmartFloorSettingsPage() {
  const t = useT();
  const canManage = usePermission("manage_modules");
  const { settings, error: settingsError } = useSmartFloor();
  const refreshSettings = useSmartFloorStore((s) => s.refresh);
  const { data, error, refresh } = useSettingsData(canManage, load, t("smartFloor.loadFailed"));

  const refreshAll = useCallback(async () => {
    await Promise.all([refreshSettings(), refresh()]);
  }, [refreshSettings, refresh]);

  return (
    <SettingsPage
      loading={!data || !settings}
      error={error ?? (settings || !settingsError ? null : t("settingsAdmin.moduleLoadFailed"))}
      onRetry={() => void refreshAll()}
      tabs={<ModulesBackLink />}
    >
      {data && settings && (
        <SmartFloorModule
          settings={settings}
          tags={data.tags}
          categories={data.categories}
          onChanged={refreshAll}
        />
      )}
    </SettingsPage>
  );
}
