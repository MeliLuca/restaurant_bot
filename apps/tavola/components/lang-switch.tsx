"use client";

import { useLang, type Lang } from "~/client/i18n";

const LANGS: Array<{ id: Lang; label: string; name: string }> = [
  { id: "it", label: "IT", name: "Italiano" },
  { id: "en", label: "EN", name: "English" },
];

export function LangSwitch() {
  const { lang, setLang, t } = useLang();
  return (
    <div role="group" aria-label={t("common.language")} className="flex h-11 items-center rounded-full bg-card p-1 shadow-card">
      {LANGS.map((l) => (
        <button
          key={l.id}
          type="button"
          lang={l.id}
          aria-label={l.name}
          aria-pressed={lang === l.id}
          onClick={() => setLang(l.id)}
          className={
            "h-9 min-w-[40px] rounded-full px-2 text-[13px] font-bold tracking-wide transition-colors duration-200 " +
            (lang === l.id ? "bg-ink text-paper" : "text-ink-soft")
          }
        >
          {l.label}
        </button>
      ))}
    </div>
  );
}
