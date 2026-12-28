"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { TranslationKey } from "@/lib/i18n/dictionaries";
import { useT } from "@/lib/i18n/use-translation";
import { canOpen, pageAccess, SETTINGS_GROUPS } from "@/lib/settings/sections";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";

const LABELS: Record<string, TranslationKey> = {
  "/settings/printers": "settings.navPrinters",
  "/settings/print-templates": "settings.navPrintTemplates",
  "/settings/print-texts": "settings.navPrintTexts",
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
    <nav
      aria-label={t("settings.navPrint")}
      className="flex w-full gap-1 self-start rounded-lg bg-muted p-1 sm:w-auto"
    >
      {pages.map((p) => (
        <Link
          key={p.href}
          href={p.href}
          aria-current={p.href === current ? "page" : undefined}
          className={cn(
            "flex min-h-11 flex-1 items-center justify-center rounded-md px-2 text-center text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:flex-none sm:px-4",
            p.href === current
              ? "bg-background text-foreground shadow"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {t(LABELS[p.href])}
        </Link>
      ))}
    </nav>
  );
}
