"use client";

import { PrintTabs } from "@/components/settings/print-tabs";
import { PrintTemplatesLibrary } from "@/components/settings/print-templates-library";
import { usePrintData } from "@/components/settings/print/use-print-data";
import { SettingsPage } from "@/components/settings/shared/settings-page";
import { usePermission } from "@/stores/auth-store";

export default function PrintTemplatesPage() {
  const canManage = usePermission("manage_printers");
  const canEditTexts = usePermission("edit_print_texts");
  const { data, error, refresh } = usePrintData(canManage || canEditTexts);

  return (
    <SettingsPage
      width="wide"
      tabs={<PrintTabs />}
      loading={!data}
      error={error}
      onRetry={() => void refresh()}
    >
      {data && (
        <PrintTemplatesLibrary
          templates={data.templates}
          printers={data.printers}
          company={data.settings}
          canManage={canManage}
          onChanged={refresh}
        />
      )}
    </SettingsPage>
  );
}
