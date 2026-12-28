"use client";

import { usePathname } from "next/navigation";
import { Lock, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SettingsNav } from "@/components/settings/settings-nav";
import { useT } from "@/lib/i18n/use-translation";
import { canOpen, pageAccess } from "@/lib/settings/sections";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";

const NO_PERMISSIONS: string[] = [];

/**
 * The frame of every page of Impostazioni: title, chips, and the states they
 * all share. Same left edge everywhere, never centred; the chips keep one
 * width so they do not move from page to page.
 *
 * The permission comes from the address (`src/lib/settings/sections.ts`), so a
 * page cannot forget it. A page still skips its own fetch when not allowed, and
 * leaves `loading` on: the permission may arrive a moment later (AuthGate).
 *
 * `children` are unmounted while loading or in error: set `loading` for the
 * first load only, not on every refresh, or open panels and drafts are lost.
 */
export function SettingsPage({
  width = "normal",
  loading = false,
  error = null,
  onRetry,
  tabs,
  children,
}: {
  width?: "normal" | "wide";
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  /** Tabs above the content: they stay put while it loads or fails */
  tabs?: React.ReactNode;
  children: React.ReactNode;
}) {
  const t = useT();
  const pathname = usePathname();
  const permissions = useAuthStore((s) => s.user?.permissions ?? NO_PERMISSIONS);
  const access = pageAccess(pathname);
  const blocked = access !== null && !canOpen(access, permissions);

  return (
    <div className="flex flex-col gap-6 p-4 sm:p-6">
      <h1 className="text-2xl font-semibold">{t("settings.title")}</h1>
      <div className="w-full max-w-3xl">
        <SettingsNav />
      </div>

      <div
        className={cn(
          "flex w-full flex-col gap-6",
          width === "wide" ? "max-w-7xl" : "max-w-3xl",
        )}
      >
        {!blocked && tabs}
        {blocked ? (
          <div className="flex flex-col items-center gap-2 rounded-xl border px-4 py-10 text-center">
            <Lock className="h-8 w-8 text-muted-foreground" aria-hidden />
            <p className="font-medium">{t("settingsUi.noPermissionTitle")}</p>
            <p className="text-sm text-muted-foreground">
              {t("settingsUi.noPermissionBody", {
                permission: access.anyOf.map((p) => t(`perm.${p}.label`)).join(", "),
              })}
            </p>
          </div>
        ) : error ? (
          <div role="alert" className="flex flex-col items-center gap-3 py-8 text-center">
            <TriangleAlert className="h-8 w-8 text-amber-500" aria-hidden />
            <p className="text-sm text-muted-foreground">{error}</p>
            {onRetry && (
              <Button className="h-11" onClick={onRetry}>
                {t("common.retry")}
              </Button>
            )}
          </div>
        ) : loading ? (
          <div
            role="status"
            aria-label={t("settingsUi.loading")}
            className="h-64 animate-pulse rounded-xl bg-muted"
          />
        ) : (
          children
        )}
      </div>
    </div>
  );
}
