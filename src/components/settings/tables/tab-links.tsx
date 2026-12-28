"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useT } from "@/lib/i18n/use-translation";
import { cn } from "@/lib/utils";

/**
 * Page tabs that live in the address (`?tab=`), so Back and shared links work.
 * Real links: the unsaved-changes guard catches them like any other. The first
 * tab is the plain address.
 */
export function TabLinks({
  tabs,
  active,
}: {
  tabs: { id: string; label: string }[];
  active: string;
}) {
  const pathname = usePathname();
  const t = useT();
  return (
    <nav
      aria-label={t("settingsLists.tabsLabel")}
      className="flex w-full gap-1 rounded-lg bg-muted p-1 sm:w-fit">
      {tabs.map((tab, i) => (
        <Link
          key={tab.id}
          href={i === 0 ? pathname : `${pathname}?tab=${tab.id}`}
          scroll={false}
          aria-current={tab.id === active ? "page" : undefined}
          className={cn(
            "flex min-h-11 flex-1 items-center justify-center whitespace-nowrap rounded-md px-4 text-sm font-medium sm:flex-none",
            tab.id === active
              ? "bg-background text-foreground shadow"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
