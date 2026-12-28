"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Wifi, WifiOff } from "lucide-react";
import { useUnsavedGuard } from "@/components/settings/shared/use-unsaved-guard";
import { errorText } from "@/lib/settings/error-text";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ModuleSwitch } from "@/components/settings/smart-floor-module";
import {
  fetchBridgeStatus,
  updateQrSettings,
  type QrSettingsPatch,
} from "@/lib/qr-ordering/staff-api";
import { bridgeState, normalizePublicUrl } from "@/lib/qr-ordering/helpers";
import type { QrBridgeStatus, QrOrderingSettings } from "@/lib/database.types";
import type { TranslationKey } from "@/lib/i18n/dictionaries";
import { useT } from "@/lib/i18n/use-translation";
import { useNow } from "@/hooks/use-now";
import { cn } from "@/lib/utils";

type SwitchKey = "enabled" | "allow_variations" | "pay_full" | "pay_items" | "pay_even";

const MODULE_SWITCHES: { key: SwitchKey; label: TranslationKey; help: TranslationKey }[] = [
  { key: "enabled", label: "qr.general.enabled", help: "qr.general.enabledHelp" },
  { key: "allow_variations", label: "qr.general.variations", help: "qr.general.variationsHelp" },
];
const PAYMENT_SWITCHES: typeof MODULE_SWITCHES = [
  { key: "pay_full", label: "qr.general.payFull", help: "qr.general.payFullHelp" },
  { key: "pay_items", label: "qr.general.payItems", help: "qr.general.payItemsHelp" },
  { key: "pay_even", label: "qr.general.payEven", help: "qr.general.payEvenHelp" },
];

/** How often the bridge status is re-read (it is offline after 30 s) */
const BRIDGE_POLL_MS = 5_000;

export function QrGeneralTab({
  settings,
  onSaved,
}: {
  settings: QrOrderingSettings;
  onSaved: (s: QrOrderingSettings) => void;
}) {
  const t = useT();
  const [saving, setSaving] = useState<string | null>(null);
  const [url, setUrl] = useState(settings.public_url ?? "");
  useEffect(() => setUrl(settings.public_url ?? ""), [settings.public_url]);

  async function save(patch: QrSettingsPatch, what: string) {
    setSaving(what);
    try {
      onSaved(await updateQrSettings(patch));
      return true;
    } catch (e) {
      toast.error(errorText(e, t, t("qr.settings.saveFailed")));
      return false;
    } finally {
      setSaving(null);
    }
  }

  const urlTrimmed = url.trim();
  const urlValid = urlTrimmed === "" || normalizePublicUrl(urlTrimmed) !== null;
  const urlDirty = (normalizePublicUrl(urlTrimmed) ?? "") !== (settings.public_url ?? "");

  const { dialog } = useUnsavedGuard(urlTrimmed !== (settings.public_url ?? ""));

  async function saveUrl() {
    if (!urlValid) return;
    if (await save({ public_url: urlTrimmed || null }, "url")) toast.success(t("qr.settings.saved"));
  }

  const rows = (list: typeof MODULE_SWITCHES, disabledAll = false) =>
    list.map((s) => (
      <div key={s.key} className="flex items-center gap-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="font-medium">{t(s.label)}</p>
          <p className="text-sm text-muted-foreground">{t(s.help)}</p>
        </div>
        <ModuleSwitch
          checked={settings[s.key]}
          disabled={saving !== null || disabledAll}
          label={t(s.label)}
          onLabel={t("qr.settings.on")}
          offLabel={t("qr.settings.off")}
          onChange={(on) => void save({ [s.key]: on }, s.key)}
        />
      </div>
    ));

  return (
    <div className="flex flex-col gap-4">
      <BridgeStatusCard />

      <Card>
        <CardHeader className="pb-0">
          <CardTitle className="text-lg">{t("qr.general.moduleTitle")}</CardTitle>
        </CardHeader>
        <CardContent className="divide-y">{rows(MODULE_SWITCHES)}</CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-0">
          <CardTitle className="text-lg">{t("qr.general.paymentsTitle")}</CardTitle>
          <p className="text-sm text-muted-foreground">{t("qr.general.paymentsHelp")}</p>
        </CardHeader>
        <CardContent className="divide-y">{rows(PAYMENT_SWITCHES)}</CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-lg">{t("qr.general.urlTitle")}</CardTitle>
          <p className="text-sm text-muted-foreground">{t("qr.general.urlHelp")}</p>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          <form
            className="flex flex-col gap-2 sm:flex-row"
            onSubmit={(e) => {
              e.preventDefault();
              void saveUrl();
            }}
          >
            <Input
              type="url"
              inputMode="url"
              autoComplete="off"
              spellCheck={false}
              value={url}
              placeholder={t("qr.general.urlPlaceholder")}
              onChange={(e) => setUrl(e.target.value)}
              aria-invalid={!urlValid}
              aria-label={t("qr.general.urlTitle")}
              className="h-11 sm:flex-1"
            />
            <Button
              type="submit"
              className="h-11"
              disabled={!urlValid || !urlDirty || saving !== null}
            >
              {t("qr.general.urlSave")}
            </Button>
          </form>
          {!urlValid && (
            <p className="text-sm text-destructive">{t("qr.general.urlInvalid")}</p>
          )}
        </CardContent>
      </Card>
      {dialog}
    </div>
  );
}

/** "Ponte online/offline", from the bridge's last contact (offline after 30 s) */
function BridgeStatusCard() {
  const t = useT();
  const now = useNow(BRIDGE_POLL_MS);
  const [status, setStatus] = useState<QrBridgeStatus | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () =>
      fetchBridgeStatus()
        .then((s) => alive && setStatus(s))
        .catch(() => {});
    void load();
    const id = setInterval(load, BRIDGE_POLL_MS);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  const state = bridgeState(status?.last_contact_at ?? null, now);
  const online = state === "online";
  const when = status?.last_contact_at
    ? new Date(status.last_contact_at).toLocaleString(undefined, {
        dateStyle: "short",
        timeStyle: "medium",
      })
    : null;

  return (
    <Card
      className={cn(
        online
          ? "border-emerald-300 dark:border-emerald-800"
          : "border-amber-300 dark:border-amber-800",
      )}
    >
      <CardContent className="flex items-start gap-3 py-4">
        {online ? (
          <Wifi className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
        ) : (
          <WifiOff className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
        )}
        <div className="min-w-0 flex-1" role="status">
          <p className="font-semibold">
            {state === "online"
              ? t("qr.general.bridgeOnline")
              : state === "offline"
                ? t("qr.general.bridgeOffline")
                : t("qr.general.bridgeNever")}
          </p>
          {when && (
            <p className="text-sm text-muted-foreground">
              {t("qr.general.bridgeLastContact", { when })}
            </p>
          )}
          {!online && (
            <p className="mt-1 text-sm text-muted-foreground">
              {t("qr.general.bridgeOfflineHelp")}
            </p>
          )}
          {!online && status?.last_error && (
            <p className="mt-1 break-words text-sm text-muted-foreground">
              {t("qr.general.bridgeLastError", { error: status.last_error })}
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
