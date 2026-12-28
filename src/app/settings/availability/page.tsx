"use client";

import { useCallback, useEffect, useState } from "react";
import { AvailabilityBoard } from "@/components/settings/availability-board";
import { SettingsPage } from "@/components/settings/shared/settings-page";
import {
  fetchIngredients,
  fetchMenuItemsWithIngredients,
  type MenuItemWithIngredients,
} from "@/lib/settings-api";
import type { Ingredient } from "@/lib/database.types";
import { useT } from "@/lib/i18n/use-translation";
import { usePermission } from "@/stores/auth-store";

export default function AvailabilitySettingsPage() {
  const t = useT();
  const canManage = usePermission("manage_availability");
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [items, setItems] = useState<MenuItemWithIngredients[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!canManage) {
      setLoading(false);
      return;
    }
    try {
      const [g, i] = await Promise.all([
        fetchIngredients(),
        fetchMenuItemsWithIngredients(),
      ]);
      setIngredients(g);
      setItems(i);
      setError(null);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : t("settings.failedLoadAvailability"),
      );
    } finally {
      setLoading(false);
    }
  }, [canManage, t]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <SettingsPage loading={loading} error={error} onRetry={() => void refresh()}>
      <AvailabilityBoard ingredients={ingredients} items={items} onChanged={refresh} />
    </SettingsPage>
  );
}
