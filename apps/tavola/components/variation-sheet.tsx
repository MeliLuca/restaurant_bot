"use client";

import { useMemo, useState } from "react";
import { MAX_LINE_QUANTITY, type MenuItem, type MenuSnapshot } from "@rms/qr-contracts";
import {
  EMPTY_VARIATIONS,
  addablePantry,
  toggleAddition,
  toggleNote,
  toggleRemoval,
  variationPricePreview,
  variationsToModifiers,
  type VariationState,
} from "@/lib/pos/variation-selection";
import { toCents } from "@/lib/money";
import { useT } from "~/client/i18n";
import { useMoney } from "~/client/format";
import { useSession } from "~/client/session";
import { errorKey } from "~/client/errors";
import { Sheet } from "./sheet";
import { QtyStepper } from "./qty-stepper";
import { useToast } from "./toast";
import { IconCheck, IconClose, IconPlus, IconSearch } from "./icons";

const SUGGESTIONS = 8;

/**
 * Variation editor, a simplified version of the waiter's: remove the dish's
 * ingredients, search the pantry to add, note rapide. The price preview uses
 * the POS rules (lib/pos/variation-selection) — the bridge charges the same.
 */
export function VariationSheet({
  item,
  menu,
  currency,
  onClose,
}: {
  item: MenuItem | null;
  menu: MenuSnapshot;
  currency: string;
  onClose: () => void;
}) {
  return (
    <Sheet open={!!item} onClose={onClose} title={item?.name ?? ""} subtitle={item?.description ?? undefined}>
      {item && <Editor key={item.id} item={item} menu={menu} currency={currency} onDone={onClose} />}
    </Sheet>
  );
}

function Editor({
  item,
  menu,
  currency,
  onDone,
}: {
  item: MenuItem;
  menu: MenuSnapshot;
  currency: string;
  onDone: () => void;
}) {
  const t = useT();
  const money = useMoney(currency);
  const toast = useToast();
  const { addLine } = useSession();
  const [vars, setVars] = useState<VariationState>(EMPTY_VARIATIONS);
  const [noteIds, setNoteIds] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);

  const preview = useMemo(
    () => variationPricePreview(item.price, variationsToModifiers(item.ingredients, menu.pantry, vars)),
    [item, menu.pantry, vars],
  );
  const pantry = useMemo(
    () => addablePantry(menu.pantry, item.ingredients, vars, query, SUGGESTIONS),
    [menu.pantry, item.ingredients, vars, query],
  );
  const noteOrder = useMemo(() => menu.notes.map((n) => n.id), [menu.notes]);
  const lineTotal = (toCents(preview.total) * qty) / 100;

  const submit = async () => {
    setBusy(true);
    const r = await addLine({
      menuItemId: item.id,
      quantity: qty,
      removedIngredientIds: vars.removedIds,
      addedIngredientIds: vars.addedIds,
      noteIds,
    });
    setBusy(false);
    if (r.ok) onDone();
    else toast(t(errorKey(r.code)), "error");
  };

  return (
    <div className="flex flex-col gap-6 pb-2">
      {item.ingredients.length > 0 && (
        <section>
          <h3 className="font-display text-[17px] font-bold">{t("variations.remove")}</h3>
          <p className="mb-2.5 text-[13px] text-ink-soft">{t("variations.removeHint")}</p>
          <div className="flex flex-wrap gap-2">
            {item.ingredients.map((ing) => {
              const removed = vars.removedIds.includes(ing.id);
              return (
                <button
                  key={ing.id}
                  type="button"
                  aria-pressed={removed}
                  onClick={() => setVars((v) => toggleRemoval(v, ing.id))}
                  className={
                    "inline-flex h-11 items-center gap-1.5 rounded-full border-2 px-4 text-[15px] font-semibold transition-colors duration-200 " +
                    (removed
                      ? "border-tomato bg-tomato-soft text-tomato-deep"
                      : "border-line bg-card text-ink")
                  }
                >
                  {removed && <IconClose size={15} strokeWidth={2.6} />}
                  {removed ? t("cart.without", { name: ing.name }) : ing.name}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {menu.pantry.length > 0 && (
        <section>
          <h3 className="mb-2.5 font-display text-[17px] font-bold">{t("variations.add")}</h3>
          {pantry.picked.length > 0 && (
            <ul className="mb-2.5 flex flex-wrap gap-2">
              {pantry.picked.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    aria-pressed
                    onClick={() => setVars((v) => toggleAddition(v, p.id))}
                    className="flex h-11 items-center gap-1.5 rounded-full bg-basil px-4 text-[15px] font-semibold text-white"
                  >
                    <IconCheck size={16} strokeWidth={2.6} />
                    {p.name}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <label className="relative block">
            <span className="sr-only">{t("variations.searchPlaceholder")}</span>
            <IconSearch size={20} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-soft" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("variations.searchPlaceholder")}
              enterKeyHint="search"
              className="h-12 w-full rounded-2xl border-2 border-line bg-card pl-11 pr-4 text-[16px] outline-none placeholder:text-ink-soft/70 focus:border-plum"
            />
          </label>
          {query.trim() === "" ? (
            <p className="mt-2 text-[13px] text-ink-soft">{t("variations.searchHint")}</p>
          ) : pantry.matches.length === 0 ? (
            <p className="mt-2 text-[14px] text-ink-soft">{t("variations.noMatches")}</p>
          ) : (
            <ul className="mt-2 overflow-hidden rounded-2xl bg-card shadow-card">
              {pantry.matches.map((p) => (
                <li key={p.id} className="border-b border-line last:border-0">
                  <button
                    type="button"
                    onClick={() => {
                      setVars((v) => toggleAddition(v, p.id));
                      setQuery("");
                    }}
                    className="flex min-h-[52px] w-full items-center gap-3 px-4 text-left text-[15.5px] active:bg-paper-2"
                  >
                    <span className="grid h-8 w-8 place-items-center rounded-full bg-basil-soft text-basil">
                      <IconPlus size={16} strokeWidth={2.6} />
                    </span>
                    <span className="min-w-0 flex-1">{p.name}</span>
                    <span className="tnum text-[14px] font-semibold text-ink-soft">
                      {p.price > 0 ? `+ ${money.euros(p.price)}` : t("variations.free")}
                    </span>
                  </button>
                </li>
              ))}
              {pantry.hiddenCount > 0 && (
                <li className="px-4 py-2.5 text-[13px] text-ink-soft">
                  {t("variations.more", { count: pantry.hiddenCount })}
                </li>
              )}
            </ul>
          )}
        </section>
      )}

      {menu.notes.length > 0 && (
        <section>
          <h3 className="mb-2.5 font-display text-[17px] font-bold">{t("variations.notes")}</h3>
          <div className="flex flex-wrap gap-2">
            {menu.notes.map((n) => {
              const on = noteIds.includes(n.id);
              return (
                <button
                  key={n.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setNoteIds((ids) => toggleNote(ids, n.id, noteOrder))}
                  className={
                    "h-11 rounded-full border-2 px-4 text-[15px] font-semibold transition-colors duration-200 " +
                    (on ? "border-sky bg-sky-soft text-sky" : "border-line bg-card text-ink")
                  }
                >
                  {n.text}
                </button>
              );
            })}
          </div>
        </section>
      )}

      <div className="sticky bottom-0 -mx-5 mt-2 border-t border-line bg-paper px-5 pb-safe pt-3">
        <div className="flex items-center justify-between pb-3">
          <div>
            <span className="text-[15px] font-semibold">{t("variations.quantity")}</span>
            {(preview.swapped || preview.tapered) && (
              <p className="text-[12.5px] font-semibold text-basil">
                {[preview.swapped && t("variations.swapped"), preview.tapered && t("variations.tapered")]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            )}
          </div>
          <QtyStepper
            value={qty}
            min={1}
            max={MAX_LINE_QUANTITY}
            onChange={setQty}
            lessLabel={t("cart.less")}
            moreLabel={t("cart.more")}
          />
        </div>
        <button
          type="button"
          onClick={submit}
          disabled={busy}
          className="mb-3 h-14 w-full rounded-2xl bg-tomato font-display text-[18px] font-bold text-white shadow-lift transition-transform active:scale-[0.98] disabled:opacity-70"
        >
          <span className="tnum">{t("variations.addToCart", { price: money.euros(lineTotal) })}</span>
        </button>
      </div>
    </div>
  );
}
