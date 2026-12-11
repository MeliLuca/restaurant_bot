"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  LayoutGrid,
  MessageCircle,
  ReceiptText,
  ShoppingBag,
} from "lucide-react";
import { useTakeawayBadge } from "@/hooks/use-takeaway-badge";
import type { Permission } from "@/lib/auth/permissions";
import type { TranslationKey } from "@/lib/i18n/dictionaries";
import { useT } from "@/lib/i18n/use-translation";
import { useAuthStore } from "@/stores/auth-store";
import { useUnreadTotal } from "@/stores/chat-store";
import { cn } from "@/lib/utils";
import { mRoutes } from "@/mobile/lib/routes";
import { QuickOrderTab } from "@/mobile/variants/shared/quick-order";
import { useUiVariant } from "@/mobile/variants/variant-store";

/**
 * Four tabs plus the Menù, and only the ones this role actually works.
 * Order-taking is a flow entered from a table, not a destination — which is
 * what keeps every label full-width and readable. The desktop bottom nav packs
 * eight cells into the same space and truncates them all ("Statis…", "Impos…").
 *
 * Take-away is the one that comes and goes: a host seating tables has no use
 * for the queue, and an irrelevant tab here costs a quarter of the bar.
 */
const TABS: {
  href: string;
  labelKey: TranslationKey;
  icon: typeof LayoutGrid;
  permission?: Permission;
  /** Drawn as a filled amber pill: the listino is a lookup, not a workspace,
   * and the user wanted it to stand apart from the other tabs (2026-12-07) */
  accent?: boolean;
}[] = [
  { href: mRoutes.tables(), labelKey: "m.tabTables", icon: LayoutGrid },
  { href: mRoutes.bills(), labelKey: "m.tabBills", icon: ReceiptText },
  {
    href: mRoutes.takeaway(),
    labelKey: "m.tabTakeaway",
    icon: ShoppingBag,
    permission: "view_takeaway",
  },
  { href: mRoutes.chat(), labelKey: "m.tabChat", icon: MessageCircle },
  { href: mRoutes.menu(), labelKey: "m.tabMenu", icon: BookOpen, accent: true },
];

/** Fired when the Menù tab is tapped while already open */
export const MENU_HOME_EVENT = "m:menu-home";

/** Focused flows own the whole screen: the tabs would both steal room from
 *  the cart bar and invite a stray tap that abandons a half-built round. */
export function isFocusedFlow(pathname: string): boolean {
  return pathname.endsWith("/order") || pathname.endsWith("/pay");
}

export function MTabBar() {
  const pathname = usePathname();
  const t = useT();
  const unread = useUnreadTotal();
  const permissions = useAuthStore((s) => s.user?.permissions ?? []);
  const takeaway = useTakeawayBadge(permissions.includes("view_takeaway"));
  const variant = useUiVariant();
  // A/B/C test: in B and C "Ordina veloce" takes the middle slot and the
  // Menù moves to an icon in the tables header
  const QuickTab = variant !== "A" ? QuickOrderTab : null;

  if (isFocusedFlow(pathname)) return null;

  // one number per tab at most; red = something is late
  const badgeFor = (href: string) =>
    href === mRoutes.chat() && unread > 0
      ? { count: unread, alert: false, label: t("nav.unreadMessages", { count: unread }) }
      : href === mRoutes.takeaway() && takeaway.open > 0
        ? {
            count: takeaway.open,
            alert: takeaway.late > 0,
            label:
              takeaway.late > 0
                ? t("nav.takeawaysLate", { count: takeaway.open, late: takeaway.late })
                : t("nav.takeawaysOpen", { count: takeaway.open }),
          }
        : null;

  const allowed = TABS.filter(
    (tab) => !tab.permission || permissions.includes(tab.permission),
  );
  // The Menù sits in the middle of whatever tabs this role has (user's
  // request, 2026-12-07): Tavoli · Conti · Menù · Asporti · Chat, or
  // Tavoli · Conti · Menù · Chat without take-away.
  const others = allowed.filter((tab) => !tab.accent);
  const accent = allowed.filter((tab) => tab.accent);
  const mid = Math.ceil(others.length / 2);
  const visible = [...others.slice(0, mid), ...accent, ...others.slice(mid)];

  return (
    <nav className="flex shrink-0 border-t bg-card pb-[env(safe-area-inset-bottom)]">
      {visible.map(({ href, labelKey, icon: Icon, accent }) => {
        const active = pathname.startsWith(href);
        const badge = badgeFor(href);
        if (accent && QuickTab) return <QuickTab key="quick-order" />;
        if (accent) {
          return (
            <Link
              key={href}
              href={href}
              // already on the Menù, deep in a category: tapping it again goes
              // back to the categories, like re-tapping a tab does elsewhere
              onClick={() => {
                if (active) window.dispatchEvent(new Event(MENU_HOME_EVENT));
              }}
              aria-current={active ? "page" : undefined}
              className="flex min-h-14 flex-1 items-center justify-center px-1 py-1.5"
            >
              <span
                className={cn(
                  "flex h-full w-full max-w-24 flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-semibold transition-colors",
                  active
                    ? "bg-amber-600 text-white"
                    : "bg-amber-400 text-amber-950",
                )}
              >
                <Icon className="h-5 w-5" />
                <span>{t(labelKey)}</span>
              </span>
            </Link>
          );
        }
        return (
          <Link
            key={href}
            href={href}
            className={cn(
              "flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-xs font-medium transition-colors",
              active
                ? "text-primary"
                : "text-muted-foreground hover:text-accent-foreground",
            )}
          >
            <span className="relative">
              <Icon className="h-6 w-6" />
              {badge && (
                <span
                  title={badge.label}
                  className={cn(
                    "absolute -right-2.5 -top-1.5 min-w-4 rounded-full px-1 text-center text-[10px] leading-4 tabular-nums",
                    badge.alert ? "bg-red-500 text-white" : "bg-primary text-primary-foreground",
                  )}
                >
                  <span aria-hidden>{badge.count > 99 ? "99+" : badge.count}</span>
                  <span className="sr-only">{badge.label}</span>
                </span>
              )}
            </span>
            <span>{t(labelKey)}</span>
          </Link>
        );
      })}
    </nav>
  );
}
