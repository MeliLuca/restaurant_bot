"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { SettingsPage } from "@/components/settings/shared/settings-page";
import {
  TablesManager,
  TagsManager,
} from "@/components/settings/tables-manager";
import { LinkTabs } from "@/components/settings/shared/link-tabs";
import { useSettingsData } from "@/components/settings/tables/use-settings-data";
import { fetchTablesWithTags, fetchTableTags } from "@/lib/settings-api";
import { useT } from "@/lib/i18n/use-translation";
import { usePermission } from "@/stores/auth-store";

const load = () => Promise.all([fetchTablesWithTags(), fetchTableTags()]);

export default function TablesSettingsPage() {
  return (
    <Suspense>
      <TablesSettings />
    </Suspense>
  );
}

function TablesSettings() {
  const t = useT();
  const canManage = usePermission("manage_floor");
  const tab = useSearchParams().get("tab") === "tags" ? "tags" : "tables";
  const { data, error, loading, refresh, retry } = useSettingsData(
    load,
    canManage,
    t("settings.failedLoadTables"),
  );

  return (
    <SettingsPage
      loading={loading}
      error={error}
      onRetry={retry}
      tabs={
        <LinkTabs
          label={t("settingsLists.tabsLabel")}
          base="/settings/tables"
          current={tab}
          tabs={[
            { id: "tables", label: t("settingsLists.tabTables") },
            { id: "tags", label: t("settingsLists.tabTags") },
          ]}
        />
      }
    >
      {data &&
        (tab === "tags" ? (
          <TagsManager tables={data[0]} tags={data[1]} onChanged={refresh} />
        ) : (
          <TablesManager tables={data[0]} tags={data[1]} onChanged={refresh} />
        ))}
    </SettingsPage>
  );
}
