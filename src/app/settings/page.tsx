"use client";

import { ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SettingsPage } from "@/components/settings/shared/settings-page";
import { UiModeCard } from "@/components/settings/ui-mode-card";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { useT } from "@/lib/i18n/use-translation";
import { useLangStore, type Lang } from "@/lib/i18n/store";
import { useAuthStore } from "@/stores/auth-store";

export default function GeneralSettingsPage() {
  const t = useT();
  const lang = useLangStore((s) => s.lang);
  const setLang = useLangStore((s) => s.setLang);
  const user = useAuthStore((s) => s.user);

  return (
    <SettingsPage>
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">{t("settings.language")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <Select value={lang} onValueChange={(v) => setLang(v as Lang)}>
            <SelectTrigger className="h-11 w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="it">{t("settings.italian")}</SelectItem>
              <SelectItem value="en">{t("settings.english")}</SelectItem>
            </SelectContent>
          </Select>
          <span className="text-sm text-muted-foreground">
            {t("settings.languageHelp")}
          </span>
        </CardContent>
      </Card>

      <UiModeCard />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <ShieldCheck className="h-5 w-5" />{" "}
            {t("settings.signedInAs", { name: user?.name ?? "" })}
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted-foreground">
            {t("settings.role", { role: user?.roleName ?? "" })}
          </span>
          {PERMISSIONS.filter((p) =>
            user?.permissions.includes(p.key),
          ).map((p) => (
            <Badge key={p.key} variant="secondary">
              {t(`perm.${p.key}.label`)}
            </Badge>
          ))}
          {user?.permissions.length === 0 && (
            <span className="text-sm text-muted-foreground">
              {t("settings.noPermissions")}
            </span>
          )}
        </CardContent>
      </Card>
    </SettingsPage>
  );
}
