"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { MENU_TABS, MenuManager } from "@/components/settings/menu-manager";
import { LinkTabs } from "@/components/settings/shared/link-tabs";
import { SettingsPage } from "@/components/settings/shared/settings-page";
import { fetchCategories } from "@/lib/api";
import {
  fetchIngredients,
  fetchMenuItemsWithIngredients,
  fetchPrinters,
} from "@/lib/settings-api";
import { useT } from "@/lib/i18n/use-translation";
import { currentTab } from "@/lib/settings/tabs";
import { useSettingsData } from "@/lib/settings/use-settings-data";
import { usePermission } from "@/stores/auth-store";

async function load() {
  const [categories, items, ingredients, printers] = await Promise.all([
    fetchCategories(),
    fetchMenuItemsWithIngredients(),
    fetchIngredients(),
    fetchPrinters(),
  ]);
  return { categories, items, ingredients, printers };
}

export default function MenuSettingsPage() {
  // useSearchParams needs a boundary for the production build
  return (
    <Suspense fallback={<SettingsPage loading>{null}</SettingsPage>}>
      <Menu />
    </Suspense>
  );
}

function Menu() {
  const t = useT();
  const tab = currentTab(useSearchParams().get("tab"), MENU_TABS);
  const canManage = usePermission("manage_menu");
  const { data, error, refresh } = useSettingsData(canManage, load, t("settings.failedLoadMenu"));

  return (
    <SettingsPage
      loading={!data}
      error={error}
      onRetry={() => void refresh()}
      tabs={
        <LinkTabs
          label={t("settingsAdmin.menuTabs")}
          base="/settings/menu"
          current={tab}
          tabs={[
            { id: "items", label: t("settingsAdmin.tabItems") },
            { id: "categories", label: t("settingsAdmin.tabCategories") },
            { id: "ingredients", label: t("settingsAdmin.tabIngredients") },
            { id: "notes", label: t("settingsAdmin.tabNotes") },
          ]}
        />
      }
    >
      {data && <MenuManager tab={tab} {...data} onChanged={refresh} />}
    </SettingsPage>
  );
}
