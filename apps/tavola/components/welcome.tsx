"use client";

import { useState } from "react";
import { useT } from "~/client/i18n";
import { useSession } from "~/client/session";
import { LangSwitch } from "./lang-switch";

/** First screen after scanning: optional name, then join the table. */
export function Welcome() {
  const t = useT();
  const { tableLabel, join, phase } = useSession();
  const [name, setName] = useState("");
  const busy = phase === "joining";

  return (
    <main className="relative mx-auto flex min-h-[100dvh] max-w-[480px] flex-col overflow-hidden px-6 pb-8 pt-4">
      <Confetti />
      <div className="relative flex justify-end">
        <LangSwitch />
      </div>
      <div className="relative flex flex-1 flex-col justify-end pb-6">
        {tableLabel && (
          <div className="mb-5 inline-flex h-24 w-24 items-center justify-center self-start rounded-[30px] bg-tomato font-display text-[44px] font-extrabold text-white shadow-lift">
            {tableLabel}
          </div>
        )}
        <h1 className="font-display text-[38px] font-extrabold leading-[1.02] tracking-[-0.025em] text-balance">
          {tableLabel ? t("welcome.title", { label: tableLabel }) : t("welcome.titleNoLabel")}
        </h1>
        <p className="mt-3 max-w-[32ch] text-[17px] leading-relaxed text-ink-soft">{t("welcome.lead")}</p>
      </div>
      <form
        className="relative rounded-[26px] bg-card p-5 shadow-card"
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy) void join(name.trim() || undefined);
        }}
      >
        <label htmlFor="guest-name" className="text-[15px] font-semibold">
          {t("welcome.nameLabel")}
        </label>
        <input
          id="guest-name"
          value={name}
          onChange={(e) => setName(e.target.value.slice(0, 40))}
          placeholder={t("welcome.namePlaceholder")}
          autoComplete="given-name"
          enterKeyHint="go"
          className="mt-2 h-[52px] w-full rounded-2xl border-2 border-line bg-paper px-4 text-[17px] outline-none transition-colors placeholder:text-ink-soft/70 focus:border-tomato"
        />
        <p className="mt-2 text-[13px] leading-snug text-ink-soft">{t("welcome.nameHint")}</p>
        <button
          type="submit"
          disabled={busy}
          className="mt-5 h-14 w-full rounded-2xl bg-tomato font-display text-[18px] font-bold text-white shadow-lift transition-transform active:scale-[0.98] disabled:opacity-70"
        >
          {busy ? t("welcome.joining") : t("welcome.start")}
        </button>
      </form>
    </main>
  );
}

/** Scattered palette shapes behind the welcome — the one decorative moment. */
function Confetti() {
  return (
    <svg aria-hidden className="pointer-events-none absolute -right-20 -top-6 h-[440px] w-[440px]" viewBox="0 0 360 360">
      <circle cx="250" cy="110" r="92" fill="rgb(var(--saffron))" />
      <circle cx="140" cy="60" r="34" fill="rgb(var(--tomato))" />
      <rect x="200" y="210" width="70" height="70" rx="20" transform="rotate(18 235 245)" fill="rgb(var(--basil))" />
      <circle cx="120" cy="190" r="16" fill="rgb(var(--plum))" />
      <circle cx="320" cy="250" r="22" fill="rgb(var(--sky))" />
    </svg>
  );
}
