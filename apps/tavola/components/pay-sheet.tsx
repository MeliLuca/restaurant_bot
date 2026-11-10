"use client";

import { useMemo, useState } from "react";
import type { BillSnapshot, PaymentMode, SettingsSnapshot } from "@rms/qr-contracts";
import { remainingBalanceCents, toCents } from "@/lib/money";
import { evenSharesPaid, evenSharesLeft, previewEvenShareCents, previewItemsPaymentCents } from "@/lib/pos/bill-preview";
import { useT, type TKey } from "~/client/i18n";
import { useMoney } from "~/client/format";
import { useSession } from "~/client/session";
import { errorKey } from "~/client/errors";
import { Sheet } from "./sheet";
import { QtyStepper } from "./qty-stepper";
import { useToast } from "./toast";
import { IconCheck } from "./icons";

const MODES: Array<{ id: PaymentMode; label: TKey; hint: TKey }> = [
  { id: "full", label: "pay.full", hint: "pay.fullHint" },
  { id: "items", label: "pay.items", hint: "pay.itemsHint" },
  { id: "even", label: "pay.even", hint: "pay.evenHint" },
];

/** Only the modes the restaurant switched on; amounts from bill-preview, the
 * same rules the server charges with. */
export function PaySheet({
  open,
  onClose,
  bill,
  settings,
  lockedItemIds,
  covers,
}: {
  open: boolean;
  onClose: () => void;
  bill: BillSnapshot;
  settings: SettingsSnapshot;
  lockedItemIds: string[];
  covers: number | null;
}) {
  const t = useT();
  const money = useMoney(settings.currency);
  const toast = useToast();
  const { pay } = useSession();
  const modes = MODES.filter((m) => settings.payModes[m.id]);
  const [mode, setMode] = useState<PaymentMode | null>(null);
  const current = mode && settings.payModes[mode] ? mode : (modes[0]?.id ?? null);
  const [picked, setPicked] = useState<string[]>([]);
  const sharesPaid = evenSharesPaid(bill.payments);
  const minPeople = Math.max(2, sharesPaid + 1);
  const [people, setPeople] = useState(() => Math.max(minPeople, covers ?? 2));
  const [busy, setBusy] = useState(false);

  const payable = useMemo(
    () => bill.lines.filter((l) => l.paid_by_payment_id === null && !lockedItemIds.includes(l.id)),
    [bill.lines, lockedItemIds],
  );
  const pickedValid = picked.filter((id) => payable.some((l) => l.id === id));
  const headCount = Math.max(people, minPeople);

  const amountCents =
    current === "full"
      ? Math.max(0, remainingBalanceCents(bill.order, bill.payments))
      : current === "items"
        ? previewItemsPaymentCents(bill.order, bill.lines, bill.payments, pickedValid)
        : current === "even"
          ? previewEvenShareCents(bill.order, bill.payments, evenSharesLeft(bill.payments, headCount))
          : 0;

  const submit = async () => {
    if (!current || amountCents <= 0) return;
    setBusy(true);
    const r = await pay(
      current === "full"
        ? { mode: "full" }
        : current === "items"
          ? { mode: "items", itemIds: pickedValid }
          : { mode: "even", shares: headCount },
    );
    if (!r.ok) {
      setBusy(false);
      toast(t(errorKey(r.code)), "error");
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t("pay.title")}
      footer={
        <div className="pb-3">
          {current === "items" && pickedValid.length === 0 && (
            <p className="mb-2 text-center text-[13px] text-ink-soft">{t("pay.selectLines")}</p>
          )}
          <button
            type="button"
            onClick={submit}
            disabled={busy || amountCents <= 0}
            className="h-14 w-full rounded-2xl bg-basil font-display text-[18px] font-bold text-white shadow-lift transition-transform active:scale-[0.98] disabled:bg-line disabled:text-ink-soft disabled:shadow-none"
          >
            <span className="tnum">{busy ? t("pay.creating") : t("pay.payAmount", { amount: money.cents(amountCents) })}</span>
          </button>
        </div>
      }
    >
      <div role="radiogroup" aria-label={t("pay.title")} className="flex flex-col gap-2">
        {modes.map((m) => {
          const on = m.id === current;
          return (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setMode(m.id)}
              className={
                "flex min-h-[64px] items-center gap-3 rounded-[20px] border-2 px-4 py-3 text-left transition-colors duration-200 " +
                (on ? "border-basil bg-basil-soft" : "border-transparent bg-card shadow-card")
              }
            >
              <span
                className={
                  "grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 " +
                  (on ? "border-basil bg-basil text-white" : "border-line")
                }
              >
                {on && <IconCheck size={14} strokeWidth={3} />}
              </span>
              <span>
                <span className="block text-[16px] font-bold">{t(m.label)}</span>
                <span className="block text-[13.5px] text-ink-soft">{t(m.hint)}</span>
              </span>
            </button>
          );
        })}
      </div>

      {current === "items" && (
        <ul className="mt-5 flex flex-col gap-2">
          {payable.map((l) => {
            const on = pickedValid.includes(l.id);
            return (
              <li key={l.id}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  onClick={() => setPicked((p) => (on ? p.filter((x) => x !== l.id) : [...p, l.id]))}
                  className={
                    "flex min-h-[56px] w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left transition-colors " +
                    (on ? "bg-basil-soft" : "bg-card shadow-card")
                  }
                >
                  <span
                    className={
                      "grid h-6 w-6 shrink-0 place-items-center rounded-md border-2 " +
                      (on ? "border-basil bg-basil text-white" : "border-line")
                    }
                  >
                    {on && <IconCheck size={14} strokeWidth={3} />}
                  </span>
                  <span className="tnum w-7 shrink-0 text-[15px] font-semibold text-ink-soft">{l.quantity}×</span>
                  <span className="min-w-0 flex-1 text-[15.5px]">{l.isCoperto ? t("bill.coperto") : l.name}</span>
                  <span className="tnum text-[15px] font-bold">
                    {money.euros((toCents(l.unit_price) * l.quantity) / 100)}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {current === "even" && (
        <div className="mt-5 rounded-[20px] bg-card p-4 shadow-card">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[16px] font-bold">{t("pay.people")}</span>
            <QtyStepper
              value={headCount}
              min={minPeople}
              max={50}
              onChange={setPeople}
              lessLabel={t("pay.lessPeople")}
              moreLabel={t("pay.morePeople")}
              size="lg"
            />
          </div>
          {sharesPaid > 0 && (
            <p className="mt-2 text-[13.5px] text-ink-soft">{t("pay.sharesPaid", { count: sharesPaid })}</p>
          )}
          <div className="mt-3 flex items-baseline justify-between border-t border-dashed border-line pt-3">
            <span className="text-[15px] font-semibold">{t("pay.oneShare")}</span>
            <span className="tnum font-display text-[22px] font-bold">{money.cents(amountCents)}</span>
          </div>
        </div>
      )}
    </Sheet>
  );
}
