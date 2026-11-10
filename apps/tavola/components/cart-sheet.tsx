"use client";

import { useState } from "react";
import { MAX_LINE_QUANTITY, type CartLineView, type RoundView } from "@rms/qr-contracts";
import { toCents } from "@/lib/money";
import { useT } from "~/client/i18n";
import { useMoney } from "~/client/format";
import { useSession } from "~/client/session";
import { errorKey } from "~/client/errors";
import { Sheet } from "./sheet";
import { QtyStepper } from "./qty-stepper";
import { RoundsList } from "./rounds-list";
import { useToast } from "./toast";
import { IconChef } from "./icons";

export function cartTotals(cart: CartLineView[]) {
  const count = cart.reduce((n, l) => n + l.quantity, 0);
  const total = cart.reduce((c, l) => c + toCents(l.unitPrice) * l.quantity, 0) / 100;
  return { count, total };
}

/** One line's variations in a short caption: "senza basilico · + bufala · Ben cotta" */
export function useVariationCaption() {
  const t = useT();
  return (l: Pick<CartLineView, "removed" | "added" | "notes">) =>
    [
      ...l.removed.map((r) => t("cart.without", { name: r.name })),
      ...l.added.map((a) => `+ ${a.name}`),
      ...l.notes.map((n) => n.text),
    ].join(" · ");
}

export function CartSheet({
  open,
  onClose,
  cart,
  rounds,
  currency,
}: {
  open: boolean;
  onClose: () => void;
  cart: CartLineView[];
  rounds: RoundView[];
  currency: string;
}) {
  const t = useT();
  const money = useMoney(currency);
  const toast = useToast();
  const { setQuantity, sendRound } = useSession();
  const caption = useVariationCaption();
  const [busyLine, setBusyLine] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const { total } = cartTotals(cart);

  const change = async (l: CartLineView, q: number) => {
    setBusyLine(l.lineId);
    const r = await setQuantity(l.lineId, q);
    setBusyLine(null);
    if (!r.ok) toast(t(errorKey(r.code)), "error");
  };

  const send = async () => {
    setSending(true);
    const r = await sendRound();
    setSending(false);
    if (r.ok) toast(t("cart.sentToast"), "success");
    else toast(t(errorKey(r.code)), "error");
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t("cart.title")}
      subtitle={t("cart.shared")}
      footer={
        cart.length > 0 ? (
          <div className="pb-3">
            <div className="flex items-baseline justify-between">
              <span className="text-[15px] font-semibold">{t("cart.total")}</span>
              <span className="tnum font-display text-[24px] font-bold">{money.euros(total)}</span>
            </div>
            <p className="mb-3 mt-0.5 text-[12.5px] text-ink-soft">{t("cart.priceNote")}</p>
            <button
              type="button"
              onClick={send}
              disabled={sending}
              className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-tomato font-display text-[18px] font-bold text-white shadow-lift transition-transform active:scale-[0.98] disabled:opacity-70"
            >
              <IconChef size={22} />
              {sending ? t("cart.sending") : t("cart.send")}
            </button>
          </div>
        ) : undefined
      }
    >
      {cart.length === 0 ? (
        <p className="rounded-[20px] bg-paper-2 px-4 py-6 text-center text-[15px] text-ink-soft">{t("cart.empty")}</p>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {cart.map((l) => {
            const cap = caption(l);
            return (
              <li key={l.lineId} className="rounded-[20px] bg-card p-3.5 shadow-card">
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-[16px] font-semibold leading-snug">{l.name}</p>
                    {cap && <p className="mt-0.5 text-[13.5px] leading-snug text-plum">{cap}</p>}
                    <p className="mt-1.5">
                      <span
                        className={
                          "inline-flex items-center rounded-full px-2 py-0.5 text-[12px] font-bold " +
                          (l.mine ? "bg-saffron-soft text-saffron-ink" : "bg-sky-soft text-sky")
                        }
                      >
                        {l.mine ? t("common.you") : t("cart.addedBy", { name: l.addedBy.label })}
                      </span>
                    </p>
                  </div>
                  <span className="tnum pt-0.5 font-display text-[17px] font-bold">
                    {money.euros((toCents(l.unitPrice) * l.quantity) / 100)}
                  </span>
                </div>
                <div className="mt-2.5 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => change(l, 0)}
                    disabled={busyLine === l.lineId}
                    className="-ml-1 h-11 rounded-full px-2 text-[14px] font-semibold text-tomato-deep disabled:opacity-50"
                  >
                    {t("cart.remove")}
                  </button>
                  <QtyStepper
                    value={l.quantity}
                    min={0}
                    max={MAX_LINE_QUANTITY}
                    disabled={busyLine === l.lineId}
                    onChange={(q) => change(l, q)}
                    lessLabel={t("cart.less")}
                    moreLabel={t("cart.more")}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <RoundsList rounds={rounds} />
    </Sheet>
  );
}
