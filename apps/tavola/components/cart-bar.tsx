"use client";

import { useT } from "~/client/i18n";
import { useMoney } from "~/client/format";
import { IconBag } from "./icons";

/** Sticky bottom bar: pieces, total, open the cart. */
export function CartBar({
  count,
  total,
  currency,
  onOpen,
  children,
}: {
  count: number;
  total: number;
  currency: string;
  onOpen: () => void;
  /** banners shown just above the bar (round status, payment…) */
  children?: React.ReactNode;
}) {
  const t = useT();
  const money = useMoney(currency);
  const empty = count === 0;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 mx-auto max-w-[480px] px-3 pb-safe">
      <div className="pointer-events-auto flex flex-col gap-2 pb-3">
        {children}
        <button
          type="button"
          onClick={onOpen}
          className="flex h-[64px] w-full items-center gap-3 rounded-[22px] bg-ink pl-2.5 pr-2.5 text-left text-paper shadow-lift transition-transform active:scale-[0.99]"
        >
          <span className={`relative grid h-12 w-12 shrink-0 place-items-center rounded-2xl ${empty ? "bg-paper/10" : "bg-tomato"}`}>
            <IconBag size={24} />
            {!empty && (
              <span
                key={count}
                className="tnum absolute -right-1.5 -top-1.5 grid h-6 min-w-6 animate-bump place-items-center rounded-full bg-saffron px-1.5 text-[12.5px] font-extrabold text-ink ring-2 ring-ink"
              >
                {count}
              </span>
            )}
          </span>
          <span className="min-w-0 flex-1">
            {empty ? (
              <span className="text-[15px] font-medium text-paper/75">{t("cartBar.empty")}</span>
            ) : (
              <>
                <span className="tnum block font-display text-[20px] font-bold leading-none">{money.euros(total)}</span>
                <span className="mt-1 block text-[12.5px] text-paper/70">
                  {count === 1 ? t("cartBar.oneItem") : t("cartBar.items", { count })}
                </span>
              </>
            )}
          </span>
          <span
            className={
              "flex h-12 items-center rounded-2xl px-4 font-display text-[16px] font-bold " +
              (empty ? "bg-paper/10 text-paper/80" : "bg-saffron text-ink")
            }
          >
            {t("cartBar.view")}
          </span>
        </button>
      </div>
    </div>
  );
}
