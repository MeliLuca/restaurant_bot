"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { Lock, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PrintTemplateEditor } from "@/components/settings/print-template-editor";
import { usePrintData } from "@/components/settings/print/use-print-data";
import { useT } from "@/lib/i18n/use-translation";
import { canOpen, pageAccess } from "@/lib/settings/sections";
import { useAuthStore } from "@/stores/auth-store";

const NO_PERMISSIONS: string[] = [];

// Full screen, outside `SettingsPage`: the permission is checked here, from the
// same list
export default function PrintTemplateEditorPage() {
  const t = useT();
  const { id } = useParams<{ id: string }>();
  const access = pageAccess(usePathname());
  const permissions = useAuthStore((s) => s.user?.permissions ?? NO_PERMISSIONS);
  const allowed = access !== null && canOpen(access, permissions);
  const { data, error, refresh } = usePrintData(allowed);
  // a new editor for each version loaded: its draft is seeded from the row
  const [version, setVersion] = useState(0);
  const row = data?.templates.find((tpl) => tpl.id === id);

  async function reload() {
    if (await refresh()) setVersion((v) => v + 1);
  }

  if (!allowed) {
    return (
      <Message
        icon={<Lock className="h-8 w-8 text-muted-foreground" aria-hidden />}
        title={t("settingsUi.noPermissionTitle")}
        body={t("settingsUi.noPermissionBody", {
          permission: (access?.anyOf ?? []).map((p) => t(`perm.${p}.label`)).join(", "),
        })}
      />
    );
  }
  if (error) {
    return (
      <Message
        icon={<TriangleAlert className="h-8 w-8 text-amber-500" aria-hidden />}
        title={error}
      >
        <Button className="h-11" onClick={() => void refresh()}>
          {t("common.retry")}
        </Button>
      </Message>
    );
  }
  if (!data) {
    return (
      <div
        role="status"
        aria-label={t("settingsUi.loading")}
        className="m-4 h-96 animate-pulse rounded-xl bg-muted sm:m-6"
      />
    );
  }
  if (!row) {
    return (
      <Message
        icon={<TriangleAlert className="h-8 w-8 text-amber-500" aria-hidden />}
        title={t("printTemplates.notFound")}
      >
        <Button asChild variant="outline" className="h-11">
          <Link href="/settings/print-templates">{t("settingsPrint.backToTemplates")}</Link>
        </Button>
      </Message>
    );
  }
  return (
    <PrintTemplateEditor
      key={`${row.id}-${version}`}
      row={row}
      printers={data.printers}
      company={data.settings}
      canManage={permissions.includes("manage_printers")}
      onReload={reload}
    />
  );
}

function Message({
  icon,
  title,
  body,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  body?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-12 text-center">
      {icon}
      <p className="font-medium">{title}</p>
      {body && <p className="text-sm text-muted-foreground">{body}</p>}
      {children}
    </div>
  );
}
