"use client";

import { useRef } from "react";
import { useT } from "~/client/i18n";
import { SessionProvider, useSession, type Phase } from "~/client/session";
import { StatusScreen } from "./status-screen";
import { Welcome } from "./welcome";
import { ToastProvider } from "./toast";
import { IconAlert, IconCheck, IconChef, IconQr } from "./icons";

/** Wraps every /t/[qrToken] page: joins the table, then shows the page —
 * or the screen for a table that cannot take orders. */
export function TableApp({ qrToken, children }: { qrToken: string; children: React.ReactNode }) {
  return (
    <SessionProvider qrToken={qrToken}>
      <ToastProvider>
        <Gate>{children}</Gate>
      </ToastProvider>
    </SessionProvider>
  );
}

function Gate({ children }: { children: React.ReactNode }) {
  const t = useT();
  const { phase, retry } = useSession();
  // "joining" right after the welcome form keeps the form (busy) on screen
  const before = useRef<Phase>("boot");
  if (phase !== "joining") before.current = phase;
  const fromWelcome = before.current === "welcome";

  const retryButton = (
    <button
      type="button"
      onClick={retry}
      className="h-14 w-full rounded-2xl bg-ink font-display text-[18px] font-bold text-paper shadow-lift active:scale-[0.98]"
    >
      {t("common.retry")}
    </button>
  );

  switch (phase) {
    case "ready":
      return <>{children}</>;
    case "welcome":
      return <Welcome />;
    case "joining":
      return fromWelcome ? <Welcome /> : <Loading label={t("welcome.rejoining")} />;
    case "boot":
      return <Loading label={t("common.loading")} />;
    case "closed":
      return (
        <StatusScreen
          tone="basil"
          icon={<IconCheck size={40} strokeWidth={2.4} />}
          title={t("status.closedTitle")}
          body={t("status.closedBody")}
        />
      );
    case "disabled":
      return (
        <StatusScreen tone="saffron" icon={<IconChef size={40} />} title={t("status.disabledTitle")} body={t("status.disabledBody")} />
      );
    case "not_found":
      return (
        <StatusScreen tone="sky" icon={<IconQr size={40} />} title={t("status.notFoundTitle")} body={t("status.notFoundBody")} />
      );
    case "too_many":
      return (
        <StatusScreen
          tone="saffron"
          icon={<IconAlert size={40} />}
          title={t("status.tooManyTitle")}
          body={t("status.tooManyBody")}
          action={retryButton}
        />
      );
    case "error":
      return (
        <StatusScreen
          tone="tomato"
          icon={<IconAlert size={40} />}
          title={t("status.errorTitle")}
          body={t("status.errorBody")}
          action={retryButton}
        />
      );
  }
}

function Loading({ label }: { label: string }) {
  return (
    <main className="grid min-h-[100dvh] place-items-center" aria-busy="true">
      <div className="flex flex-col items-center gap-4">
        <div className="flex gap-1.5" aria-hidden>
          <span className="h-3 w-3 animate-bounce rounded-full bg-tomato [animation-delay:-0.3s]" />
          <span className="h-3 w-3 animate-bounce rounded-full bg-saffron [animation-delay:-0.15s]" />
          <span className="h-3 w-3 animate-bounce rounded-full bg-basil" />
        </div>
        <p className="text-[15px] font-medium text-ink-soft">{label}</p>
      </div>
    </main>
  );
}
