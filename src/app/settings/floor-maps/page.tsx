"use client";

import { useSettingsData } from "@/components/settings/tables/use-settings-data";
import { FloorMapsManager } from "@/components/settings/floor-maps-manager";
import { SettingsPage } from "@/components/settings/shared/settings-page";
import { fetchFloorMaps } from "@/lib/floor/maps";
import { useT } from "@/lib/i18n/use-translation";
import { fetchTablesWithTags, fetchTableTags } from "@/lib/settings-api";
import { usePermission } from "@/stores/auth-store";

const load = () => Promise.all([fetchFloorMaps(), fetchTablesWithTags(), fetchTableTags()]);

export default function FloorMapsSettingsPage() {
  const t = useT();
  const canManage = usePermission("manage_floor");
  const { data, error, loading, refresh, retry } = useSettingsData(
    load,
    canManage,
    t("floorMapsMgr.failedLoad"),
  );

  return (
    <SettingsPage width="wide" loading={loading} error={error} onRetry={retry}>
      {data && (
        <FloorMapsManager maps={data[0]} tables={data[1]} tags={data[2]} onChanged={refresh} />
      )}
    </SettingsPage>
  );
}
