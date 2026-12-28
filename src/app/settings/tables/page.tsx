"use client";

import { useCallback, useEffect, useState } from "react";
import { SettingsPage } from "@/components/settings/shared/settings-page";
import {
  TablesManager,
  TagsManager,
} from "@/components/settings/tables-manager";
import {
  fetchTablesWithTags,
  fetchTableTags,
  type TableWithTags,
} from "@/lib/settings-api";
import type { TableTag } from "@/lib/database.types";
import { useT } from "@/lib/i18n/use-translation";
import { usePermission } from "@/stores/auth-store";

export default function TablesSettingsPage() {
  const t = useT();
  const canManage = usePermission("manage_floor");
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
      const [t, g] = await Promise.all([
        fetchTablesWithTags(),
        fetchTableTags(),
      ]);
      setTables(t);
      setTags(g);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("settings.failedLoadTables"));
    } finally {
      setLoading(false);
    }
  }, [canManage, t]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <SettingsPage loading={loading} error={error} onRetry={() => void refresh()}>
      <TablesManager tables={tables} tags={tags} onChanged={refresh} />
      <TagsManager tags={tags} tables={tables} onChanged={refresh} />
    </SettingsPage>
  );
}
