"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n/use-translation";
import { activeSection, visibleGroups } from "@/lib/settings/sections";
import { useAuthStore } from "@/stores/auth-store";

const NO_PERMISSIONS: string[] = [];

/**
 * The chips of Impostazioni, grouped by theme with a thin line between groups.
 *
 * The line is each group's left border. The row is pulled left by exactly the
 * border plus its padding (17px) and the frame clips it, so the group that
 * opens a row shows no line and its first chip sits on the page's left edge,
 * wherever the rows happen to break. The frame's own 4px padding, cancelled by
 * its margin, is room for the focus ring.
 */
export function SettingsNav() {
  const pathname = usePathname();
  const t = useT();
  const permissions = useAuthStore((s) => s.user?.permissions ?? NO_PERMISSIONS);
  const active = activeSection(pathname);

  return (
    <nav aria-label={t("settingsUi.sections")} className="-m-1 overflow-hidden p-1">
      <div className="-ml-[17px] flex flex-wrap gap-x-4 gap-y-2">
        {visibleGroups(permissions).map((group) => (
          <div key={group.id} className="flex flex-wrap gap-2 border-l border-border pl-4">
            {group.sections.map((s) => (
              <Link
                key={s.id}
                href={s.href}
                aria-current={s.id === active ? "page" : undefined}
                className={cn(
                  "flex h-11 items-center rounded-full border px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                  s.id === active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-accent",
                )}
              >
                {t(s.labelKey)}
              </Link>
            ))}
          </div>
        ))}
      </div>
    </nav>
  );
}
