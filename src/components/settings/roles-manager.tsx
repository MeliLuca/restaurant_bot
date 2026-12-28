"use client";

import { useState } from "react";
import { toast } from "sonner";
import { ChevronRight, Plus } from "lucide-react";
import { errorText } from "@/lib/settings/error-text";
import { ConfirmDeleteDialog } from "@/components/settings/shared/confirm-delete-dialog";
import { RolePanel } from "@/components/settings/staff/role-panel";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { Permission } from "@/lib/auth/permissions";
import {
  createRole,
  deleteRole,
  staffManagersRemain,
  updateRolePermissions,
  type StaffMember,
} from "@/lib/staff-api";
import type { Role } from "@/lib/database.types";
import { useT } from "@/lib/i18n/use-translation";
import { grantedByArea, togglePermission } from "@/lib/settings/permission-groups";

interface RolesManagerProps {
  roles: Role[];
  staff: StaffMember[];
  onChanged: () => Promise<void>;
}

export function RolesManager({ roles, staff, onChanged }: RolesManagerProps) {
  const t = useT();
  const [newName, setNewName] = useState("");
  const [busy, setBusy] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<Role | null>(null);
  const open = roles.find((r) => r.id === openId) ?? null;

  async function run(action: () => Promise<void>, success: string) {
    setBusy(true);
    try {
      await action();
      await onChanged();
      toast.success(success);
    } catch (e) {
      toast.error(errorText(e, t, t("roles.somethingWrong")));
    } finally {
      setBusy(false);
    }
  }

  const usersOf = (role: Role) => staff.filter((u) => u.role_id === role.id).length;

  function people(role: Role): string {
    const count = usersOf(role);
    return t(count === 1 ? "settingsAdmin.personOne" : "settingsAdmin.personMany", { count });
  }

  function active(role: Role): string {
    const count = grantedByArea(role.permissions).flatMap((a) => a.keys).length;
    return t(count === 1 ? "settingsAdmin.permissionOne" : "settingsAdmin.permissionMany", {
      count,
    });
  }

  /** Switching it off would leave nobody able to manage staff */
  function lockedKey(role: Role): Permission | null {
    if (!role.permissions.includes("manage_staff")) return null;
    const stillSomeone = staffManagersRemain(staff, roles, {
      kind: "role-perms",
      roleId: role.id,
      permissions: togglePermission(role.permissions, "manage_staff"),
    });
    return stillSomeone ? null : "manage_staff";
  }

  function toggle(role: Role, key: Permission) {
    // one save at a time: each builds on the list the last one stored
    if (busy || key === lockedKey(role)) return;
    void run(
      () => updateRolePermissions(role.id, togglePermission(role.permissions, key)),
      t("roles.roleUpdated", { name: role.name }),
    );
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
        <CardTitle className="text-lg">{t("roles.rolesPermissions")}</CardTitle>
        <CardDescription>{t("settingsAdmin.rolesIntro")}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <form onSubmit={handleCreate} className="flex flex-wrap gap-2">
          <Input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder={t("roles.newRolePlaceholder")}
            className="h-11 w-full min-w-0 sm:w-auto sm:flex-1"
            aria-label={t("roles.newRoleAria")}
          />
          <Button type="submit" className="ml-auto h-11 sm:ml-0" disabled={busy || !newName.trim()}>
            <Plus className="mr-1 h-4 w-4" /> {t("roles.addRole")}
          </Button>
        </form>

        {roles.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            {t("settingsAdmin.noRoles")}
          </p>
        ) : (
          <ul className="flex flex-col divide-y rounded-lg border">
            {roles.map((role) => (
              <li key={role.id}>
                <button
                  type="button"
                  onClick={() => setOpenId(role.id)}
                  aria-label={`${t("settingsAdmin.openRole", { name: role.name })}: ${people(role)}, ${active(role)}`}
                  className="flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block break-words font-medium">{role.name}</span>
                    <span className="block text-xs text-muted-foreground">
                      {people(role)} · {active(role)}
                    </span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>

      <RolePanel
        role={open}
        people={open ? people(open) : ""}
        busy={busy}
        lockedKey={open ? lockedKey(open) : null}
        onClose={() => setOpenId(null)}
        onToggle={toggle}
        onDelete={open && usersOf(open) === 0 ? setDeleting : null}
      />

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
