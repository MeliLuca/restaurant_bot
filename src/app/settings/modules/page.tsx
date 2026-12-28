"use client";

import { useCallback, useEffect, useState } from "react";
import { SettingsPage } from "@/components/settings/shared/settings-page";
import { SmartFloorModule } from "@/components/settings/smart-floor-module";
import { AiModule } from "@/components/settings/ai-module";
import { fetchCategories } from "@/lib/api";
import { fetchTableTags } from "@/lib/settings-api";
import type { Category, TableTag } from "@/lib/database.types";
import { useT } from "@/lib/i18n/use-translation";
import { usePermission } from "@/stores/auth-store";
import { useSmartFloor, useSmartFloorStore } from "@/stores/smart-floor-store";
import { useAiModule } from "@/stores/ai-store";

export default function ModulesSettingsPage() {
  const t = useT();
  const canManage = usePermission("manage_modules");
  const { settings, error: settingsError } = useSmartFloor();
  const refreshSettings = useSmartFloorStore((s) => s.refresh);
  // Assistente AI prototype: only in a build that carries it
  const ai = useAiModule();
  const [tags, setTags] = useState<TableTag[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!canManage) {
      setLoading(false);
      return;
    }
    try {
      const [tg, cats] = await Promise.all([
        fetchTableTags(),
        fetchCategories(),
        refreshSettings(),
      ]);
      setTags(tg);
      setCategories(cats);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("smartFloor.loadFailed"));
    } finally {
      setLoading(false);
    }
  }, [canManage, refreshSettings, t]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const shownError = error ?? (settings ? null : settingsError);

  return (
    <SettingsPage
      loading={loading || !settings}
      error={shownError}
      onRetry={() => void refresh()}
    >
      {settings && (
        <SmartFloorModule
          settings={settings}
          tags={tags}
          categories={categories}
          onChanged={refresh}
        />
      )}
      {ai.available && ai.settings && <AiModule settings={ai.settings} />}
    </SettingsPage>
  );
}
