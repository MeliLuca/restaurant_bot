"use client";

import type { MenuItem } from "@rms/qr-contracts";
import { useT } from "~/client/i18n";
import { useMoney } from "~/client/format";
import { IconPlus, IconSliders } from "./icons";

/** Photos are stored (photoUrl) but not shown yet. Flip this to show them;
 * the card already reserves the slot. */
export const SHOW_PHOTOS = false;

export function ProductCard({
  item,
  inCart,
  canCustomize,
  currency,
  busy,
  onAdd,
  onCustomize,
}: {
  item: MenuItem;
  inCart: number;
  canCustomize: boolean;
  currency: string;
  busy: boolean;
  onAdd: () => void;
  onCustomize: () => void;
}) {
  const t = useT();
  const money = useMoney(currency);
  const soldOut = !item.available;
  const photo = SHOW_PHOTOS && item.photoUrl ? item.photoUrl : null;

  return (
    <article
      className={
        "relative flex gap-3 rounded-[22px] bg-card p-3.5 shadow-card transition-opacity " +
        (soldOut ? "opacity-60" : "")
      }
    >
      {photo && (
        // eslint-disable-next-line @next/next/no-img-element -- remote menu photos, sizes unknown
        <img
          src={photo}
          alt=""
          loading="lazy"
          className="h-[88px] w-[88px] shrink-0 rounded-2xl bg-paper-2 object-cover"
        />
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <h3 className="text-[16.5px] font-semibold leading-snug">{item.name}</h3>
        {item.description && (
          <p className="mt-0.5 line-clamp-2 text-[13.5px] leading-snug text-ink-soft">{item.description}</p>
        )}
        <div className="mt-auto flex items-end gap-2 pt-2.5">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
            <span className="tnum font-display text-[18px] font-bold leading-none">{money.euros(item.price)}</span>
            {soldOut ? (
              <span className="rounded-full bg-paper-2 px-2.5 py-1 text-[12px] font-bold uppercase tracking-wide text-ink-soft">
                {t("menu.soldOut")}
              </span>
            ) : (
              canCustomize && (
                <button
                  type="button"
                  onClick={onCustomize}
                  className="-my-2 inline-flex h-9 items-center gap-1 rounded-full px-1 text-[13.5px] font-semibold text-plum underline-offset-4 active:underline"
                >
                  <IconSliders size={16} />
                  {t("menu.customize")}
                </button>
              )
            )}
          </div>
          <button
            type="button"
            disabled={soldOut || busy}
            onClick={onAdd}
            aria-label={t("menu.add", { name: item.name })}
            className="relative grid h-11 w-11 shrink-0 place-items-center rounded-full bg-tomato text-white shadow-[0_6px_14px_-6px_rgb(var(--tomato)/0.9)] transition-transform active:scale-90 disabled:bg-line disabled:text-ink-soft disabled:shadow-none"
          >
            <IconPlus size={22} strokeWidth={2.4} />
            {inCart > 0 && (
              <span
                key={inCart}
                aria-label={t("menu.inCart", { count: inCart })}
                className="tnum absolute -right-1.5 -top-1.5 grid h-6 min-w-6 animate-bump place-items-center rounded-full bg-saffron px-1.5 text-[12.5px] font-extrabold text-ink ring-2 ring-card"
              >
                {inCart}
              </span>
            )}
          </button>
        </div>
      </div>
    </article>
  );
}
