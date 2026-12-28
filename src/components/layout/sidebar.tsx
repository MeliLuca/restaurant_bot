"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  CalendarClock,
  ChefHat,
  LayoutGrid,
  LogOut,
  MessageCircle,
  ReceiptText,
  Settings,
  ShoppingBag,
  Sparkles,
  TrendingUp,
  UserRound,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { Permission } from "@/lib/auth/permissions";
import type { TranslationKey } from "@/lib/i18n/dictionaries";
import { useT } from "@/lib/i18n/use-translation";
import { leaveSafely } from "@/lib/settings/leave";
import { useAuthStore } from "@/stores/auth-store";
import { useAiModule } from "@/stores/ai-store";
import { BrandName } from "./brand";
import { NavBadge, useNavBadges } from "./nav-badges";

const NAV_ITEMS: {
  href: string;
  labelKey: TranslationKey;
  icon: typeof LayoutGrid;
  permission?: Permission;
  /** Shown only while the Assistente AI prototype is on; desktop rail only */
  aiModule?: boolean;
}[] = [
  { href: "/floor-plan", labelKey: "nav.floorPlan", icon: LayoutGrid },
  {
    href: "/prenotazioni",
    labelKey: "nav.reservations",
    icon: CalendarClock,
    permission: "manage_reservations",
  },
  { href: "/pos", labelKey: "nav.pos", icon: ReceiptText, permission: "take_orders" },
  { href: "/asporto", labelKey: "nav.takeaway", icon: ShoppingBag, permission: "view_takeaway" },
  { href: "/kitchen", labelKey: "nav.kitchen", icon: ChefHat },
  { href: "/chat", labelKey: "nav.chat", icon: MessageCircle },
  { href: "/stats", labelKey: "nav.stats", icon: BarChart3, permission: "view_stats" },
  { href: "/analytics", labelKey: "nav.analytics", icon: TrendingUp, permission: "view_stats" },
  { href: "/assistente", labelKey: "nav.assistant", icon: Sparkles, permission: "use_ai", aiModule: true },
  { href: "/settings", labelKey: "nav.settings", icon: Settings },
];

export function Sidebar() {
  const pathname = usePathname();
  const t = useT();
  const user = useAuthStore((s) => s.user);
  const signOut = useAuthStore((s) => s.signOut);
  const badges = useNavBadges();
  const ai = useAiModule();

  const visibleItems = NAV_ITEMS.filter(
    (item) =>
      (!item.permission || (user?.permissions.includes(item.permission) ?? false)) &&
      (!item.aiModule || ai.enabled),
  );
  // the prototype is desktop only: the phone bottom nav never shows it
  const phoneItems = visibleItems.filter((item) => !item.aiModule);

  const badgeFor = (href: string) => {
    const badge = badges.get(href);
    return badge && <NavBadge badge={badge} />;
  };

  return (
    <>
    {/* Phones: the side rail would eat a quarter of the width — swap it for a
        fixed bottom nav; <main> reserves the height via pb-14 sm:pb-0 */}
    <nav className="fixed inset-x-0 bottom-0 z-40 flex border-t bg-card print:hidden sm:hidden">
      {phoneItems.map(({ href, labelKey, icon: Icon }) => {
        const active = pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            className={cn(
              "flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-medium transition-colors",
              active
                ? "text-primary"
                : "text-muted-foreground hover:text-accent-foreground",
            )}
          >
            <span className="relative">
              <Icon className="h-5 w-5" />
              {badgeFor(href)}
            </span>
            <span className="max-w-full truncate">{t(labelKey)}</span>
          </Link>
        );
      })}
      {user && (
        <button
          type="button"
          onClick={() => leaveSafely(signOut)}
          className="flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-medium text-muted-foreground transition-colors hover:text-accent-foreground"
        >
          <LogOut className="h-5 w-5" />
          <span className="max-w-full truncate">{t("nav.switchUser")}</span>
        </button>
      )}
    </nav>

    <aside className="hidden h-full w-24 shrink-0 flex-col items-center border-r bg-card py-4 print:hidden sm:flex lg:w-56 lg:items-stretch lg:px-3">
      <div className="mb-6 flex items-center justify-center gap-2 px-2 lg:justify-start">
        <Image src="/icons/icon-192.png" alt="" width={48} height={48} priority unoptimized />
        <BrandName className="hidden text-2xl lg:inline" />
      </div>

      <nav className="flex flex-1 flex-col gap-2">
        {visibleItems.map(({ href, labelKey, icon: Icon }) => {
          const active = pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                // min 56px tap target for tablet use
                "flex min-h-14 flex-col items-center justify-center gap-1 rounded-lg px-2 text-xs font-medium transition-colors",
                "lg:flex-row lg:justify-start lg:gap-3 lg:px-4 lg:text-base",
                active
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
              )}
            >
              <span className="relative">
                <Icon className="h-6 w-6" />
                {badgeFor(href)}
              </span>
              <span>{t(labelKey)}</span>
            </Link>
          );
        })}
      </nav>

      {user && (
        <div className="flex flex-col items-center gap-1 border-t pt-3 lg:items-stretch">
          <div className="flex flex-col items-center gap-0.5 px-2 lg:flex-row lg:gap-2">
            <UserRound className="h-5 w-5 shrink-0 text-muted-foreground" />
            <div className="min-w-0 text-center lg:text-left">
              <div className="truncate text-sm font-medium">{user.name}</div>
              <div className="truncate text-xs text-muted-foreground">
                {user.roleName}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => leaveSafely(signOut)}
            className="flex min-h-12 flex-col items-center justify-center gap-1 rounded-lg px-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground lg:flex-row lg:justify-start lg:gap-3 lg:px-4 lg:text-sm"
          >
            <LogOut className="h-5 w-5" />
            <span>{t("nav.switchUser")}</span>
          </button>
        </div>
      )}
    </aside>
    </>
  );
}
