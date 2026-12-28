import Link from "next/link";
import { tabHref } from "@/lib/settings/tabs";
import { cn } from "@/lib/utils";

/**
 * The tabs of a settings page, as links: Back, bookmarks and the unsaved guard
 * work by themselves. `LinkTabs` is for tabs kept in the address (`?tab=`).
 */
export function TabNav({
  label,
  tabs,
}: {
  label: string;
  tabs: { href: string; label: string; current: boolean }[];
}) {
  return (
    <nav
      aria-label={label}
      className={cn(
        "grid w-full gap-1 self-start rounded-lg bg-muted p-1 sm:flex sm:w-fit",
        tabs.length === 3 ? "grid-cols-3" : "grid-cols-2",
      )}
    >
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          scroll={false}
          aria-current={tab.current ? "page" : undefined}
          className={cn(
            "flex min-h-11 items-center justify-center rounded-md px-2 text-center text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:whitespace-nowrap sm:px-4",
            tab.current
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

export function LinkTabs<T extends string>({
  label,
  base,
  tabs,
  current,
}: {
  label: string;
  base: string;
  tabs: { id: T; label: string }[];
  current: T;
}) {
  const ids = tabs.map((tab) => tab.id);
  return (
    <TabNav
      label={label}
      tabs={tabs.map((tab) => ({
        href: tabHref(base, tab.id, ids),
        label: tab.label,
        current: tab.id === current,
      }))}
    />
  );
}
