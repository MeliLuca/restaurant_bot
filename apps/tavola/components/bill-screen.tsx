"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import type { PaymentView } from "@rms/qr-contracts";
import { remainingBalanceCents, toCents } from "@/lib/money";
import { useT } from "~/client/i18n";
import { useMoney } from "~/client/format";
import { useSession } from "~/client/session";
import { LangSwitch } from "./lang-switch";
import { ConnectionBanners } from "./banners";
import { RoundsList } from "./rounds-list";
import { PaySheet } from "./pay-sheet";
import { IconAlert, IconBack, IconCheck, IconClock, IconLock } from "./icons";

const IN_FLIGHT = ["created", "pending", "succeeded"];

export function BillScreen() {
  const t = useT();
  const params = useSearchParams();
  const { qrToken, state, online } = useSession();
  const [payOpen, setPayOpen] = useState(false);
  const money = useMoney(state?.settings.currency ?? "EUR");

  if (!state) {
    return (
      <div className="grid h-[100dvh] place-items-center text-ink-soft" aria-busy="true">
        {t("common.loading")}
      </div>
    );
  }

  const { bill, settings, me } = state;
  const myPayments = state.payments.filter((p) => p.deviceId === me.deviceId);
  const myLocked = new Set(myPayments.filter((p) => IN_FLIGHT.includes(p.status)).flatMap((p) => p.itemIds));
  const focusId = params.get("pagamento");
  const focused =
    (focusId && state.payments.find((p) => p.paymentId === focusId)) ||
    [...myPayments].reverse().find((p) => IN_FLIGHT.includes(p.status));

  const remainingCents = bill ? Math.max(0, remainingBalanceCents(bill.order, bill.payments)) : 0;
  const paidCents = bill ? bill.payments.reduce((s, p) => s + toCents(p.amount), 0) : 0;
  const anyMode = settings.payModes.full || settings.payModes.items || settings.payModes.even;

  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-[480px] flex-col">
      <header className="sticky top-0 z-20 flex items-center gap-2 bg-paper px-3.5 pb-2 pt-3">
        <Link
          href={`/t/${qrToken}`}
          aria-label={t("common.back")}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-card shadow-card active:scale-95"
        >
          <IconBack size={21} />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-[26px] font-extrabold leading-none tracking-[-0.02em]">{t("bill.title")}</h1>
          <p className="mt-1 text-[13px] font-medium text-ink-soft">{t("header.table", { label: state.session.tableLabel })}</p>
        </div>
        <LangSwitch />
      </header>

      <ConnectionBanners online={online} restaurantOnline={state.restaurantOnline} />

      <main className="flex-1 px-3.5 pb-36">
        {focused && <PaymentBanner payment={focused} />}

        {!bill ? (
          <p className="mt-2 rounded-[20px] bg-paper-2 px-4 py-6 text-center text-[15px] text-ink-soft">{t("bill.empty")}</p>
        ) : (
          <>
            <ul className="mt-1 overflow-hidden rounded-[22px] bg-card shadow-card">
              {bill.lines.map((l) => {
                const paid = l.paid_by_payment_id !== null;
                const locked = !paid && state.lockedItemIds.includes(l.id);
                const mods = l.modifiers.map((m) => (m.isRemoval ? t("cart.without", { name: m.name }) : `+ ${m.name}`));
                return (
                  <li key={l.id} className={"flex gap-3 border-b border-line px-4 py-3 last:border-0 " + (paid ? "bg-paper/60" : "")}>
                    <span className="tnum w-7 shrink-0 pt-px text-[15px] font-semibold text-ink-soft">{l.quantity}×</span>
                    <div className="min-w-0 flex-1">
                      <p className={"text-[15.5px] leading-snug " + (paid ? "text-ink-soft" : "font-medium")}>
                        {l.isCoperto ? t("bill.coperto") : l.name}
                      </p>
                      {l.isCoperto && <p className="text-[12.5px] text-ink-soft">{t("bill.copertoHint")}</p>}
                      {(mods.length > 0 || l.notes) && (
                        <p className="text-[13px] leading-snug text-plum">{[...mods, l.notes].filter(Boolean).join(" · ")}</p>
                      )}
                      {paid && (
                        <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-basil-soft px-2 py-0.5 text-[12px] font-bold text-basil">
                          <IconCheck size={13} strokeWidth={3} />
                          {t("bill.paid")}
                        </span>
                      )}
                      {locked && (
                        <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-sky-soft px-2 py-0.5 text-[12px] font-bold text-sky">
                          <IconLock size={13} strokeWidth={2.4} />
                          {myLocked.has(l.id) ? t("bill.lockedMine") : t("bill.lockedOther")}
                        </span>
                      )}
                    </div>
                    <span className={"tnum shrink-0 pt-px text-[15.5px] font-bold " + (paid ? "text-ink-soft line-through" : "")}>
                      {money.euros((toCents(l.unit_price) * l.quantity) / 100)}
                    </span>
                  </li>
                );
              })}
            </ul>

            <dl className="mt-3 space-y-1.5 rounded-[22px] bg-card px-4 py-3.5 text-[15px] shadow-card">
              <Row label={t("bill.subtotal")} value={money.euros(bill.order.subtotal)} />
              <Row
                label={`${t("bill.tax")} ${Math.round(bill.order.tax_rate * 1000) / 10}%`}
                value={money.euros(bill.order.tax)}
              />
              <Row label={t("bill.total")} value={money.euros(bill.order.total)} strong />
              {paidCents > 0 && <Row label={t("bill.alreadyPaid")} value={`− ${money.cents(paidCents)}`} tone="basil" />}
              <div className="flex items-baseline justify-between border-t border-dashed border-line pt-2.5">
                <dt className="font-display text-[18px] font-bold">{t("bill.toPay")}</dt>
                <dd className="tnum font-display text-[28px] font-extrabold text-tomato">{money.cents(remainingCents)}</dd>
              </div>
            </dl>
            {!anyMode && remainingCents > 0 && (
              <p className="mt-3 rounded-2xl bg-paper-2 px-4 py-3 text-[14px] text-ink-soft">{t("bill.payAtTill")}</p>
            )}
            {remainingCents === 0 && (
              <p className="mt-3 flex items-center gap-2 rounded-2xl bg-basil-soft px-4 py-3 text-[15px] font-bold text-basil">
                <IconCheck size={19} strokeWidth={2.6} />
                {t("bill.allPaid")}
              </p>
            )}
          </>
        )}

        <RoundsList rounds={state.rounds} />
      </main>

      {bill && anyMode && remainingCents > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-[480px] px-3 pb-safe">
          <div className="pb-3">
            <button
              type="button"
              onClick={() => setPayOpen(true)}
              className="flex h-[64px] w-full items-center justify-between rounded-[22px] bg-basil px-5 font-display text-white shadow-lift transition-transform active:scale-[0.99]"
            >
              <span className="text-[20px] font-bold">{t("bill.pay")}</span>
              <span className="tnum text-[20px] font-bold">{money.cents(remainingCents)}</span>
            </button>
          </div>
        </div>
      )}

      {bill && (
        <PaySheet
          open={payOpen}
          onClose={() => setPayOpen(false)}
          bill={bill}
          settings={settings}
          lockedItemIds={state.lockedItemIds}
          covers={state.session.covers}
        />
      )}
    </div>
  );
}

function Row({ label, value, strong, tone }: { label: string; value: string; strong?: boolean; tone?: "basil" }) {
  return (
    <div className="flex items-baseline justify-between">
      <dt className={strong ? "font-semibold" : "text-ink-soft"}>{label}</dt>
      <dd className={"tnum " + (strong ? "font-bold" : "") + (tone === "basil" ? " font-semibold text-basil" : "")}>{value}</dd>
    </div>
  );
}

function PaymentBanner({ payment }: { payment: PaymentView }) {
  const t = useT();
  const s = payment.status;
  if (s === "created" || s === "pending") {
    return (
      <p role="status" className="mb-3 flex items-center gap-2.5 rounded-2xl bg-sky-soft px-4 py-3 text-[15px] font-bold text-sky">
        <IconClock size={20} className="animate-pulse" />
        {t("pay.inProgress")}
      </p>
    );
  }
  if (s === "succeeded" || s === "recorded") {
    return (
      <p role="status" className="mb-3 flex items-center gap-2.5 rounded-2xl bg-basil px-4 py-3 text-[15px] font-bold text-white">
        <IconCheck size={20} strokeWidth={2.6} />
        {t("pay.succeeded")}
      </p>
    );
  }
  return (
    <p role="status" className="mb-3 flex items-center gap-2.5 rounded-2xl bg-tomato-soft px-4 py-3 text-[15px] font-bold text-tomato-deep">
      <IconAlert size={20} />
      {s === "expired" ? t("pay.expired") : t("pay.failed")}
    </p>
  );
}
