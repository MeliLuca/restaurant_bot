"use client";

import { useCallback, useEffect, useState } from "react";
import { FloorMapsManager } from "@/components/settings/floor-maps-manager";
import { SettingsPage } from "@/components/settings/shared/settings-page";
import type { FloorMap, TableTag } from "@/lib/database.types";
import { fetchFloorMaps } from "@/lib/floor/maps";
import { useT } from "@/lib/i18n/use-translation";
import {
  fetchTablesWithTags,
  fetchTableTags,
  type TableWithTags,
} from "@/lib/settings-api";
import { usePermission } from "@/stores/auth-store";

export default function FloorMapsSettingsPage() {
  const t = useT();
  const canManage = usePermission("manage_floor");
  const [maps, setMaps] = useState<FloorMap[]>([]);
  const [tables, setTables] = useState<TableWithTags[]>([]);
  const [tags, setTags] = useState<TableTag[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!canManage) {
      setLoading(false);
      return;
    }
    try {
      const [m, tb, g] = await Promise.all([
        fetchFloorMaps(),
        fetchTablesWithTags(),
        fetchTableTags(),
      ]);
      setMaps(m);
      setTables(tb);
      setTags(g);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("floorMapsMgr.failedLoad"));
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
      loading={loading}
      error={error}
      onRetry={() => void refresh()}
    >
      <FloorMapsManager maps={maps} tables={tables} tags={tags} onChanged={refresh} />
    </SettingsPage>
  );
}
