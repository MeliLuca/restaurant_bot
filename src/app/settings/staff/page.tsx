"use client";

import { useCallback, useEffect, useState } from "react";
import { RolesManager } from "@/components/settings/roles-manager";
import { SettingsPage } from "@/components/settings/shared/settings-page";
import { UsersManager } from "@/components/settings/users-manager";
import type { Role } from "@/lib/database.types";
import { useT } from "@/lib/i18n/use-translation";
import { fetchRoles, fetchStaff, type StaffMember } from "@/lib/staff-api";
import { usePermission } from "@/stores/auth-store";

export default function StaffSettingsPage() {
  const t = useT();
  const canManage = usePermission("manage_staff");
  const [roles, setRoles] = useState<Role[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!canManage) {
      setLoading(false);
      return;
    }
    try {
      const [r, s] = await Promise.all([fetchRoles(), fetchStaff()]);
      setRoles(r);
      setStaff(s);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("auth.loadStaffFailed"));
    } finally {
      setLoading(false);
    }
  }, [canManage, t]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <SettingsPage loading={loading} error={error} onRetry={() => void refresh()}>
      <UsersManager roles={roles} staff={staff} onChanged={refresh} />
      <RolesManager roles={roles} staff={staff} onChanged={refresh} />
    </SettingsPage>
  );
}
