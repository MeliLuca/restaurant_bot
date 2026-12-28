"use client";

import { usePathname } from "next/navigation";
import { TabNav } from "@/components/settings/shared/link-tabs";
import type { TranslationKey } from "@/lib/i18n/dictionaries";
import { useT } from "@/lib/i18n/use-translation";
import { canOpen, pageAccess, SETTINGS_GROUPS } from "@/lib/settings/sections";
import { useAuthStore } from "@/stores/auth-store";

const LABELS: Record<string, TranslationKey> = {
  "/settings/printers": "settings.navPrinters",
  "/settings/print-templates": "settingsPrint.templatesTab",
};

const PAGES = SETTINGS_GROUPS.flatMap((g) => g.sections).find((s) => s.id === "print")!.pages;
const NO_PERMISSIONS: string[] = [];

/** The print pages the user can open, as tabs. Nothing when there is only one. */
export function PrintTabs() {
  const t = useT();
  const pathname = usePathname();
  const permissions = useAuthStore((s) => s.user?.permissions ?? NO_PERMISSIONS);
  const pages = PAGES.filter((p) => canOpen(p, permissions));
  const current = pageAccess(pathname)?.href;
  if (pages.length < 2) return null;

  return (
    <TabNav
      label={t("settings.navPrint")}
      tabs={pages.map((p) => ({
        href: p.href,
        label: t(LABELS[p.href]),
        current: p.href === current,
      }))}
    />
  );
}
