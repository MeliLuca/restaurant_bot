import Link from "next/link";
import { tabHref } from "@/lib/settings/tabs";
import { cn } from "@/lib/utils";

/** Tabs of a settings page, as links: Back, bookmarks and the unsaved guard
 *  work by themselves. Same look as the print tabs. */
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
    <nav
      aria-label={label}
      className="flex w-full flex-wrap gap-1 self-start rounded-lg bg-muted p-1 sm:w-auto"
    >
      {tabs.map((tab) => (
        <Link
          key={tab.id}
          href={tabHref(base, tab.id, ids)}
          scroll={false}
          aria-current={tab.id === current ? "page" : undefined}
          className={cn(
            "flex min-h-11 flex-1 items-center justify-center whitespace-nowrap rounded-md px-3 text-center text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:flex-none sm:px-4",
            tab.id === current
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
