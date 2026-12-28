"use client";

import { useCallback, useEffect, useState } from "react";
import { SettingsPage } from "@/components/settings/shared/settings-page";
import { TakeawayManager } from "@/components/settings/takeaway-manager";
import { fetchCategories } from "@/lib/api";
import { fetchCategoryLimits, fetchSlotConfig } from "@/lib/takeaway/api";
import { DEFAULT_SLOT_CONFIG, type SlotConfig } from "@/lib/takeaway/slots";
import type { Category, TakeawayCategoryLimit } from "@/lib/database.types";
import { useT } from "@/lib/i18n/use-translation";
import { usePermission } from "@/stores/auth-store";

export default function TakeawaySettingsPage() {
  const t = useT();
  const canManage = usePermission("manage_takeaway");
  const [config, setConfig] = useState<SlotConfig>(DEFAULT_SLOT_CONFIG);
  const [categories, setCategories] = useState<Category[]>([]);
  const [limits, setLimits] = useState<TakeawayCategoryLimit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!canManage) {
      setLoading(false);
      return;
    }
    try {
      const [c, cats, l] = await Promise.all([
        fetchSlotConfig(),
        fetchCategories(),
        fetchCategoryLimits(),
      ]);
      setConfig(c);
      setCategories(cats);
      setLimits(l);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("settings.failedLoadTakeaway"));
    } finally {
      setLoading(false);
    }
  }, [canManage, t]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <SettingsPage loading={loading} error={error} onRetry={() => void refresh()}>
      <TakeawayManager
        config={config}
        categories={categories}
        limits={limits}
        onChanged={refresh}
      />
    </SettingsPage>
  );
}
