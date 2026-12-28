"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { SettingsPage } from "@/components/settings/shared/settings-page";
import { LinkTabs } from "@/components/settings/shared/link-tabs";
import { useSettingsData } from "@/components/settings/tables/use-settings-data";
import { LimitsList, SlotsForm } from "@/components/settings/takeaway-manager";
import { fetchCategories } from "@/lib/api";
import { fetchCategoryLimits, fetchSlotConfig } from "@/lib/takeaway/api";
import { useT } from "@/lib/i18n/use-translation";
import { usePermission } from "@/stores/auth-store";

const load = () =>
  Promise.all([fetchSlotConfig(), fetchCategories(), fetchCategoryLimits()]);

export default function TakeawaySettingsPage() {
  return (
    <Suspense>
      <TakeawaySettings />
    </Suspense>
  );
}

function TakeawaySettings() {
  const t = useT();
  const canManage = usePermission("manage_takeaway");
  const tab = useSearchParams().get("tab") === "limits" ? "limits" : "slots";
  const { data, error, loading, refresh, retry } = useSettingsData(
    load,
    canManage,
    t("settings.failedLoadTakeaway"),
  );

  return (
    <SettingsPage
      loading={loading}
      error={error}
      onRetry={retry}
      tabs={
        <LinkTabs
          label={t("settingsLists.tabsLabel")}
          base="/settings/takeaway"
          current={tab}
          tabs={[
            { id: "slots", label: t("settingsLists.tabSlots") },
            { id: "limits", label: t("settingsLists.tabLimits") },
          ]}
        />
      }
    >
      {data &&
        (tab === "limits" ? (
          <LimitsList
            categories={data[1]}
            limits={data[2]}
            slotMinutes={data[0].slotMinutes}
            onChanged={refresh}
          />
        ) : (
          <SlotsForm config={data[0]} onChanged={refresh} />
        ))}
    </SettingsPage>
  );
}
