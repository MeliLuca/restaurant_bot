"use client";

import { Trash2 } from "lucide-react";
import { ModuleSwitch } from "@/components/settings/smart-floor-module";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import type { Permission } from "@/lib/auth/permissions";
import type { Role } from "@/lib/database.types";
import { useT } from "@/lib/i18n/use-translation";
import { PERMISSION_AREAS } from "@/lib/settings/permission-groups";

/**
 * One role's permissions, area by area, each saved as it is switched. `role`
 * must come from the live list, or the switches go stale after a save.
 */
export function RolePanel({
  role,
  people,
  busy,
  lockedKey,
  onClose,
  onToggle,
  onDelete,
}: {
  role: Role | null;
  /** How many people have it, already worded */
  people: string;
  busy: boolean;
  /** A permission that cannot be switched off here, or null */
  lockedKey: Permission | null;
  onClose: () => void;
  onToggle: (role: Role, key: Permission) => void;
  /** Absent = the role is in use and cannot be deleted */
  onDelete: ((role: Role) => void) | null;
}) {
  const t = useT();

  return (
    <Sheet open={role !== null} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right">
        {role && (
          <div className="flex h-full flex-col gap-3 px-5 pb-5">
            <SheetTitle className="break-words text-lg font-semibold">{role.name}</SheetTitle>
            <p className="text-sm text-muted-foreground">
              {people} · {t("settingsAdmin.panelHint")}
            </p>
            <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto">
              {PERMISSION_AREAS.map((area) => (
                <section key={area.id} className="flex flex-col">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {t(`settingsAdmin.area.${area.id}`)}
                  </h3>
                  {area.keys.map((key) => {
                    const locked = key === lockedKey;
                    return (
                      <div key={key} className="flex items-center gap-3 border-b py-2 last:border-b-0">
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-medium">{t(`perm.${key}.label`)}</div>
                          <div className="text-xs text-muted-foreground">
                            {t(`perm.${key}.description`)}
                          </div>
                          {locked && (
                            <div className="text-xs font-medium">
                              {t("settingsAdmin.lastManager")}
                            </div>
                          )}
                        </div>
                        {/* not disabled while saving: that would drop keyboard
                            focus, the manager ignores a second tap instead */}
                        <ModuleSwitch
                          checked={role.permissions.includes(key)}
                          disabled={locked}
                          label={t(`perm.${key}.label`)}
                          onLabel={t("settingsAdmin.on")}
                          offLabel={t("settingsAdmin.off")}
                          onChange={() => onToggle(role, key)}
                        />
                      </div>
                    );
                  })}
                </section>
              ))}
            </div>
            <Button
              variant="outline"
              className="h-11 shrink-0 text-destructive"
              disabled={busy || !onDelete}
              onClick={() => onDelete?.(role)}
            >
              <Trash2 className="mr-1.5 h-4 w-4" />
              {t("roles.deleteRoleAria", { name: role.name })}
            </Button>
            {!onDelete && (
              <p className="text-xs text-muted-foreground">{t("settingsAdmin.roleInUse")}</p>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
