"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { LinkTabs } from "@/components/settings/shared/link-tabs";
import { RolesManager } from "@/components/settings/roles-manager";
import { SettingsPage } from "@/components/settings/shared/settings-page";
import { UsersManager } from "@/components/settings/users-manager";
import { useT } from "@/lib/i18n/use-translation";
import { currentTab } from "@/lib/settings/tabs";
import { useSettingsData } from "@/lib/settings/use-settings-data";
import { fetchRoles, fetchStaff } from "@/lib/staff-api";
import { usePermission } from "@/stores/auth-store";

const TABS = ["staff", "roles"] as const;

async function load() {
  const [roles, staff] = await Promise.all([fetchRoles(), fetchStaff()]);
  return { roles, staff };
}

export default function StaffSettingsPage() {
  // useSearchParams needs a boundary for the production build
  return (
    <Suspense fallback={<SettingsPage loading>{null}</SettingsPage>}>
      <Staff />
    </Suspense>
  );
}

function Staff() {
  const t = useT();
  const tab = currentTab(useSearchParams().get("tab"), TABS);
  const canManage = usePermission("manage_staff");
  const { data, error, refresh } = useSettingsData(canManage, load, t("auth.loadStaffFailed"));

  return (
    <SettingsPage
      loading={!data}
      error={error}
      onRetry={() => void refresh()}
      tabs={
        <LinkTabs
          label={t("settingsAdmin.staffTabs")}
          base="/settings/staff"
          current={tab}
          tabs={[
            { id: "staff", label: t("settingsAdmin.tabStaff") },
            { id: "roles", label: t("settingsAdmin.tabRoles") },
          ]}
        />
      }
    >
      {data &&
        (tab === "staff" ? (
          <UsersManager roles={data.roles} staff={data.staff} onChanged={refresh} />
        ) : (
          <RolesManager roles={data.roles} staff={data.staff} onChanged={refresh} />
        ))}
    </SettingsPage>
  );
}
