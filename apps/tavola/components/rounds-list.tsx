"use client";

import { ROUND_PENDING_WARN_SECONDS, type RoundView } from "@rms/qr-contracts";
import { useT } from "~/client/i18n";
import { useNow } from "~/client/use-now";
import { IconAlert, IconCheck, IconClock } from "./icons";

export function isSlow(r: RoundView, now: number) {
  return r.status === "pending" && now - Date.parse(r.createdAt) > ROUND_PENDING_WARN_SECONDS * 1000;
}

/** Status pill of one round. */
export function RoundStatus({ round }: { round: RoundView }) {
  const t = useT();
  if (round.status === "accepted") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-basil-soft px-2.5 py-1 text-[13px] font-bold text-basil">
        <IconCheck size={15} strokeWidth={2.6} />
        {t("rounds.accepted")}
      </span>
    );
  }
  if (round.status === "rejected") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-tomato-soft px-2.5 py-1 text-[13px] font-bold text-tomato-deep">
        <IconAlert size={15} />
        {t("rounds.rejected")}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-saffron-soft px-2.5 py-1 text-[13px] font-bold text-saffron-ink">
      <IconClock size={15} className="animate-pulse" />
      {t("rounds.pending")}
    </span>
  );
}

/** Rounds sent from this table, newest first, with per-line outcome. */
export function RoundsList({ rounds }: { rounds: RoundView[] }) {
  const t = useT();
  const anyPending = rounds.some((r) => r.status === "pending");
  const now = useNow(1000, anyPending);
  if (rounds.length === 0) return null;
  const ordered = rounds.map((r, i) => ({ r, n: i + 1 })).reverse();
  return (
    <section aria-labelledby="rounds-title" className="mt-6">
      <h3 id="rounds-title" className="mb-2.5 font-display text-[18px] font-bold">
        {t("rounds.title")}
      </h3>
      <ol className="flex flex-col gap-2.5">
        {ordered.map(({ r, n }) => (
          <li key={r.roundId} className="rounded-[20px] bg-card p-3.5 shadow-card">
            <div className="flex items-center gap-2">
              <span className="font-display text-[16px] font-bold">{t("rounds.round", { n })}</span>
              <span className="tnum text-[13px] text-ink-soft">
                {new Date(r.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
              </span>
              <span className="ml-auto">
                <RoundStatus round={r} />
              </span>
            </div>
            {isSlow(r, now) && (
              <p role="status" className="mt-2.5 rounded-xl bg-saffron-soft px-3 py-2 text-[14px] font-semibold text-saffron-ink">
                {t("rounds.pendingSlow")}
              </p>
            )}
            {r.status === "rejected" && r.reason && (
              <p className="mt-2 text-[14px] text-tomato-deep">{t(`reasons.${r.reason}`)}</p>
            )}
            {r.lines.length > 0 && (
              <ul className="mt-2.5 flex flex-col gap-1.5 border-t border-dashed border-line pt-2.5">
                {r.lines.map((l) => (
                  <li key={l.lineId} className="flex items-baseline gap-2 text-[15px]">
                    <span className="tnum w-7 shrink-0 font-semibold text-ink-soft">{l.quantity}×</span>
                    <span className={"min-w-0 flex-1 " + (l.status === "rejected" ? "text-ink-soft line-through decoration-tomato/60" : "")}>
                      {l.name}
                    </span>
                    {l.status === "rejected" && (
                      <span className="shrink-0 text-[13px] font-semibold text-tomato-deep">
                        {l.reason ? t(`reasons.${l.reason}`) : t("rounds.lineRejected")}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
