"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Bot, Sparkles } from "lucide-react";
import { errorText } from "@/lib/settings/error-text";
import { ModuleRow } from "@/components/settings/modules/module-row";
import { SettingsPage } from "@/components/settings/shared/settings-page";
import { Badge } from "@/components/ui/badge";
import { updateAiSettings } from "@/lib/ai/settings";
import { useT } from "@/lib/i18n/use-translation";
import { updateSmartFloorSettings } from "@/lib/smart-floor/settings";
import { useAiModule, useAiStore } from "@/stores/ai-store";
import { useSmartFloor, useSmartFloorStore } from "@/stores/smart-floor-store";

/**
 * The modules, one row each. Every row reads its own settings, so one that
 * fails does not take the others with it. A new module is one more row.
 */
export default function ModulesSettingsPage() {
  const t = useT();
  const smartFloor = useSmartFloor();
  const refreshSmartFloor = useSmartFloorStore((s) => s.refresh);
  // Assistente AI prototype: only in a build that carries it
  const ai = useAiModule();
  const refreshAi = useAiStore((s) => s.refresh);
  const [busy, setBusy] = useState<string | null>(null);

  async function toggle(id: string, action: () => Promise<void>, success: string) {
    setBusy(id);
    try {
      await action();
      toast.success(success);
    } catch (e) {
      toast.error(errorText(e, t));
    } finally {
      setBusy(null);
    }
  }

  return (
    <SettingsPage>
      <p className="text-sm text-muted-foreground">{t("settingsAdmin.modulesIntro")}</p>

      <ModuleRow
        icon={<Sparkles className="h-5 w-5" />}
        iconClass="bg-primary text-primary-foreground"
        name={t("smartFloor.moduleName")}
        description={t("smartFloor.moduleDescription")}
        href="/settings/modules/smart-floor"
        enabled={smartFloor.settings?.enabled ?? null}
        busy={busy === "smart-floor"}
        error={smartFloor.error}
        onRetry={() => void refreshSmartFloor()}
        onToggle={(on) =>
          void toggle(
            "smart-floor",
            async () => {
              await updateSmartFloorSettings({ enabled: on });
              await refreshSmartFloor();
            },
            t(on ? "smartFloor.turnedOn" : "smartFloor.turnedOff"),
          )
        }
      />

      {ai.available && (
        <ModuleRow
          icon={<Bot className="h-5 w-5" />}
          iconClass="bg-violet-600 text-white"
          name={t("ai.module.title")}
          badge={
            <Badge variant="outline" className="border-amber-500 text-amber-700">
              {t("ai.prototype")}
            </Badge>
          }
          description={t("ai.module.description")}
          href="/settings/modules/ai"
          enabled={ai.settings?.enabled ?? null}
          busy={busy === "ai"}
          error={ai.error}
          onRetry={() => void refreshAi()}
          onToggle={(on) =>
            void toggle(
              "ai",
              async () => {
                await updateAiSettings({ enabled: on });
                await refreshAi();
              },
              t(on ? "ai.module.enabled" : "ai.module.disabled"),
            )
          }
        />
      )}
    </SettingsPage>
  );
}
