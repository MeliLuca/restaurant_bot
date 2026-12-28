"use client";

import { ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SettingsPage } from "@/components/settings/shared/settings-page";
import { UiModeCard } from "@/components/settings/ui-mode-card";
import { useT } from "@/lib/i18n/use-translation";
import { useLangStore, type Lang } from "@/lib/i18n/store";
import { grantedByArea } from "@/lib/settings/permission-groups";
import { useAuthStore } from "@/stores/auth-store";

export default function GeneralSettingsPage() {
  const t = useT();
  const lang = useLangStore((s) => s.lang);
  const setLang = useLangStore((s) => s.setLang);
  const user = useAuthStore((s) => s.user);
  const areas = grantedByArea(user?.permissions ?? []);

  return (
    <SettingsPage>
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">{t("settings.language")}</CardTitle>
          <CardDescription>{t("settings.languageHelp")}</CardDescription>
        </CardHeader>
        <CardContent>
          <Select value={lang} onValueChange={(v) => setLang(v as Lang)}>
            <SelectTrigger className="h-11 w-48" aria-label={t("settings.language")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="it">{t("settings.italian")}</SelectItem>
              <SelectItem value="en">{t("settings.english")}</SelectItem>
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      <UiModeCard />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <ShieldCheck className="h-5 w-5 shrink-0" />
            {t("settings.signedInAs", { name: user?.name ?? "" })}
          </CardTitle>
          <CardDescription>
            {t("settingsAdmin.accessIntro", { role: user?.roleName ?? "" })}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {areas.map((area) => (
            <section key={area.id} className="flex flex-col gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t(`settingsAdmin.area.${area.id}`)}
              </h3>
              <ul className="flex flex-wrap gap-2">
                {area.keys.map((key) => (
                  <li key={key}>
                    <Badge variant="secondary">{t(`perm.${key}.label`)}</Badge>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {areas.length === 0 && (
            <p className="text-sm text-muted-foreground">{t("settings.noPermissions")}</p>
          )}
        </CardContent>
      </Card>
    </SettingsPage>
  );
}
