"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { ModuleSwitch } from "@/components/settings/smart-floor-module";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useT } from "@/lib/i18n/use-translation";
import { cn } from "@/lib/utils";

/**
 * One module in the list: what it is, on or off, and its settings. A module
 * that cannot be read says so on its own row, the others stay usable.
 */
export function ModuleRow({
  icon,
  iconClass,
  name,
  badge,
  description,
  href,
  enabled,
  busy,
  error,
  onRetry,
  onToggle,
}: {
  icon: React.ReactNode;
  iconClass: string;
  name: string;
  badge?: React.ReactNode;
  description: string;
  href: string;
  /** null while it is still being read */
  enabled: boolean | null;
  busy: boolean;
  error: string | null;
  onRetry: () => void;
  onToggle: (on: boolean) => void;
}) {
  const t = useT();

  return (
    <Card>
      <CardContent className="flex flex-col gap-3 p-4">
        <div className="flex items-start gap-3">
          <div
            className={cn(
              "flex h-11 w-11 shrink-0 items-center justify-center rounded-lg",
              iconClass,
            )}
            aria-hidden
          >
            {icon}
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="flex flex-wrap items-center gap-2 text-base font-semibold">
              {name}
              {badge}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">{description}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          {enabled !== null ? (
            <ModuleSwitch
              checked={enabled}
              disabled={busy}
              label={name}
              onLabel={t("smartFloor.on")}
              offLabel={t("smartFloor.off")}
              onChange={onToggle}
            />
          ) : error ? (
            <div role="alert" className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-destructive">{t("settingsAdmin.moduleLoadFailed")}</span>
              <Button variant="outline" className="h-11" onClick={onRetry}>
                {t("common.retry")}
              </Button>
            </div>
          ) : (
            <span className="text-sm text-muted-foreground">{t("common.loading")}</span>
          )}
          <Link
            href={href}
            aria-label={t("settingsAdmin.moduleSettingsAria", { name })}
            className={cn(buttonVariants({ variant: "outline" }), "ml-auto h-11")}
          >
            {t("settingsAdmin.moduleSettings")}
            <ChevronRight className="ml-1 h-4 w-4" />
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
