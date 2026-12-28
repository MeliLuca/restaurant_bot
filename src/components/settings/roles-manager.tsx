"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Check, Plus, Trash2 } from "lucide-react";
import { ConfirmDeleteDialog } from "@/components/settings/shared/confirm-delete-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PERMISSIONS } from "@/lib/auth/permissions";
import {
  createRole,
  deleteRole,
  staffManagersRemain,
  updateRolePermissions,
  type StaffMember,
} from "@/lib/staff-api";
import type { Role } from "@/lib/database.types";
import { useT } from "@/lib/i18n/use-translation";
import { cn } from "@/lib/utils";

interface RolesManagerProps {
  roles: Role[];
  staff: StaffMember[];
  onChanged: () => Promise<void>;
}

export function RolesManager({ roles, staff, onChanged }: RolesManagerProps) {
  const t = useT();
  const [newName, setNewName] = useState("");
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState<Role | null>(null);

  async function run(action: () => Promise<void>, success: string) {
    setBusy(true);
    try {
      await action();
      await onChanged();
      toast.success(success);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("roles.somethingWrong"));
    } finally {
      setBusy(false);
    }
  }

  function togglePermission(role: Role, key: string) {
    const has = role.permissions.includes(key);
    const next = has
      ? role.permissions.filter((p) => p !== key)
      : [...role.permissions, key];

    if (
      has &&
      key === "manage_staff" &&
      !staffManagersRemain(staff, roles, {
        kind: "role-perms",
        roleId: role.id,
        permissions: next,
      })
    ) {
      toast.error(t("roles.leaveNoStaffManager"));
      return;
    }
    void run(
      () => updateRolePermissions(role.id, next),
      t("roles.roleUpdated", { name: role.name }),
    );
  }

  function handleDelete(role: Role) {
    if (staff.some((u) => u.role_id === role.id)) {
      toast.error(t("roles.reassignUsersFirst", { name: role.name }));
      return;
    }
    setDeleting(role);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return;
    await run(() => createRole(name), t("roles.roleCreated", { name }));
    setNewName("");
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("roles.rolesPermissions")}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        {roles.map((role) => {
          const userCount = staff.filter((u) => u.role_id === role.id).length;
          return (
            <div key={role.id} className="rounded-lg border p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <span className="font-semibold">{role.name}</span>
                  <span className="ml-2 text-xs text-muted-foreground">
                    {userCount === 1
                      ? t("roles.userCountOne", { count: userCount })
                      : t("roles.userCountMany", { count: userCount })}
                  </span>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-11 w-11 text-muted-foreground"
                  aria-label={t("roles.deleteRoleAria", { name: role.name })}
                  disabled={busy}
                  onClick={() => handleDelete(role)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
              <div className="flex flex-wrap gap-2">
                {PERMISSIONS.map((p) => {
                  const active = role.permissions.includes(p.key);
                  return (
                    <button
                      key={p.key}
                      type="button"
                      disabled={busy}
                      title={t(`perm.${p.key}.description`)}
                      onClick={() => togglePermission(role, p.key)}
                      className={cn(
                        "flex min-h-10 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors disabled:opacity-50",
                        active
                          ? "border-primary bg-primary text-primary-foreground"
                          : "text-muted-foreground hover:bg-accent",
                      )}
                    >
                      {active && <Check className="h-3.5 w-3.5" />}
                      {t(`perm.${p.key}.label`)}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}

        <form onSubmit={handleCreate} className="flex gap-2">
          <Input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder={t("roles.newRolePlaceholder")}
            className="h-12"
            aria-label={t("roles.newRoleAria")}
          />
          <Button
            type="submit"
            className="h-12"
            disabled={busy || !newName.trim()}
          >
            <Plus className="mr-1 h-4 w-4" /> {t("roles.addRole")}
          </Button>
        </form>
      </CardContent>
      <ConfirmDeleteDialog
        open={deleting !== null}
        title={t("settingsUi.deleteRoleTitle", { name: deleting?.name ?? "" })}
        confirmLabel={t("roles.deleteRoleAria", { name: deleting?.name ?? "" })}
        busy={busy}
        onClose={() => setDeleting(null)}
        onConfirm={() => {
          if (!deleting) return;
          const { id, name } = deleting;
          return run(() => deleteRole(id), t("roles.roleDeleted", { name }));
        }}
      >
        <p className="text-sm">{t("settingsUi.deleteRoleEffect")}</p>
      </ConfirmDeleteDialog>
    </Card>
  );
}
