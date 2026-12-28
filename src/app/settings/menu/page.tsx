"use client";

import { useCallback, useEffect, useState } from "react";
import { MenuManager } from "@/components/settings/menu-manager";
import { SettingsPage } from "@/components/settings/shared/settings-page";
import { fetchCategories } from "@/lib/api";
import {
  fetchIngredients,
  fetchMenuItemsWithIngredients,
  fetchPrinters,
  type MenuItemWithIngredients,
} from "@/lib/settings-api";
import type { Category, Ingredient, Printer } from "@/lib/database.types";
import { useT } from "@/lib/i18n/use-translation";
import { usePermission } from "@/stores/auth-store";

export default function MenuSettingsPage() {
  const t = useT();
  const canManage = usePermission("manage_menu");
  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<MenuItemWithIngredients[]>([]);
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [printers, setPrinters] = useState<Printer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!canManage) {
      setLoading(false);
      return;
    }
    try {
      const [c, i, g, p] = await Promise.all([
        fetchCategories(),
        fetchMenuItemsWithIngredients(),
        fetchIngredients(),
        fetchPrinters(),
      ]);
      setCategories(c);
      setItems(i);
      setIngredients(g);
      setPrinters(p);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("settings.failedLoadMenu"));
    } finally {
      setLoading(false);
    }
  }, [canManage, t]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <SettingsPage loading={loading} error={error} onRetry={() => void refresh()}>
      <MenuManager
        categories={categories}
        items={items}
        ingredients={ingredients}
        printers={printers}
        onChanged={refresh}
      />
    </SettingsPage>
  );
}
