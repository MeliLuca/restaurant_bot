"use client";

import { PrintTabs } from "@/components/settings/print-tabs";
import { PrintersManager } from "@/components/settings/printers-manager";
import { usePrintData } from "@/components/settings/print/use-print-data";
import { SettingsPage } from "@/components/settings/shared/settings-page";
import { usePermission } from "@/stores/auth-store";

export default function PrintersSettingsPage() {
  const { data, error, refresh } = usePrintData(usePermission("manage_printers"));

  return (
    <SettingsPage
      width="wide"
      tabs={<PrintTabs />}
      loading={!data}
      error={error}
      onRetry={() => void refresh()}
    >
      {data && (
        <PrintersManager
          printers={data.printers}
          templates={data.templates}
          onChanged={refresh}
        />
      )}
    </SettingsPage>
  );
}
