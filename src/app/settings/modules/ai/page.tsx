"use client";

import { AiModule } from "@/components/settings/ai-module";
import { ModulesBackLink } from "@/components/settings/modules/back-link";
import { SettingsPage } from "@/components/settings/shared/settings-page";
import { useT } from "@/lib/i18n/use-translation";
import { useAiModule, useAiStore } from "@/stores/ai-store";

export default function AiSettingsPage() {
  const t = useT();
  const ai = useAiModule();
  const refresh = useAiStore((s) => s.refresh);

  return (
    <SettingsPage
      loading={ai.available && !ai.settings}
      // a later re-read that fails keeps what is on screen, and the draft
      error={ai.settings || !ai.error ? null : t("settingsAdmin.moduleLoadFailed")}
      onRetry={() => void refresh()}
      tabs={<ModulesBackLink />}
    >
      {ai.available && ai.settings ? (
        <AiModule settings={ai.settings} />
      ) : (
        <p className="rounded-xl border px-4 py-10 text-center text-sm text-muted-foreground">
          {t("settingsAdmin.moduleUnavailable")}
        </p>
      )}
    </SettingsPage>
  );
}
