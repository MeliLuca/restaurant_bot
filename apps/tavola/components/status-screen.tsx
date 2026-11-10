"use client";

import { LangSwitch } from "./lang-switch";

/** Full-page message for states where the guest cannot order. */
export function StatusScreen({
  tone,
  icon,
  title,
  body,
  action,
}: {
  tone: "tomato" | "saffron" | "basil" | "sky";
  icon: React.ReactNode;
  title: string;
  body: string;
  action?: React.ReactNode;
}) {
  const bg = {
    tomato: "bg-tomato-soft text-tomato-deep",
    saffron: "bg-saffron-soft text-saffron-ink",
    basil: "bg-basil-soft text-basil",
    sky: "bg-sky-soft text-sky",
  }[tone];
  return (
    <main className="mx-auto flex min-h-[100dvh] max-w-[480px] flex-col px-6 pb-10 pt-4">
      <div className="flex justify-end">
        <LangSwitch />
      </div>
      <div className="flex flex-1 flex-col justify-center">
        <div className={`mb-6 grid h-20 w-20 place-items-center rounded-[26px] ${bg}`}>{icon}</div>
        <h1 className="font-display text-[30px] font-extrabold leading-[1.05] tracking-[-0.02em]">{title}</h1>
        <p className="mt-3 max-w-[34ch] text-[17px] leading-relaxed text-ink-soft">{body}</p>
        {action && <div className="mt-8">{action}</div>}
      </div>
    </main>
  );
}
