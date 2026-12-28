"use client";

import { AvailabilityBoard } from "@/components/settings/availability-board";
import { SettingsPage } from "@/components/settings/shared/settings-page";
import { useSettingsData } from "@/components/settings/tables/use-settings-data";
import { fetchIngredients, fetchMenuItemsWithIngredients } from "@/lib/settings-api";
import { useT } from "@/lib/i18n/use-translation";
import { usePermission } from "@/stores/auth-store";

const load = () => Promise.all([fetchIngredients(), fetchMenuItemsWithIngredients()]);

export default function AvailabilitySettingsPage() {
  const t = useT();
  const canManage = usePermission("manage_availability");
  const { data, error, loading, refresh, retry } = useSettingsData(
    load,
    canManage,
    t("settings.failedLoadAvailability"),
  );

  return (
    <SettingsPage loading={loading} error={error} onRetry={retry}>
      {data && (
        <AvailabilityBoard ingredients={data[0]} items={data[1]} onChanged={refresh} />
      )}
    </SettingsPage>
  );
}
