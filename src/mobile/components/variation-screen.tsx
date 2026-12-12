"use client";

import { ConversionPreview, PiecePicker } from "@/mobile/variants/shared/piece-picker";
import { useRef, useState } from "react";
import { Minus, Plus, Search, X } from "lucide-react";
import { formatMoney } from "@/lib/constants";
import {
  CUSTOM_NOTE_MAX,
  joinLineNotes,
  splitLineNotes,
} from "@/lib/pos/custom-note";
import { useT } from "@/lib/i18n/use-translation";
import {
  addablePantry,
  seedVariations,
  toggleAddition,
  toggleNote,
  toggleRemoval,
  variationPricePreview,
  variationsToModifiers,
  type VariationOption,
  type VariationState,
} from "@/lib/pos/variation-selection";
import { cn } from "@/lib/utils";
import { useKeyboardInset } from "@/mobile/hooks/use-keyboard-inset";
import {
  ADDED_TONE,
  ADD_ICON_TONE,
  REMOVED_TONE,
  VariationSummary,
  VariationTabs,
  type VariationTab,
} from "@/components/variations/variation-tabs";
import type { SelectedModifier } from "@/stores/ticket-store";

/** Suggestions under the search box; typing more narrows past the rest. */
const MAX_SUGGESTIONS = 8;

/**
 * Ingredient picker as a full-height sheet rather than a centred dialog: on a
 * phone a Radix Dialog fights the on-screen keyboard, and there is no room for
 * a dialog's margins anyway.
 *
 * Two sections — take OFF the dish's own ingredients (always free), put ON
 * anything from the pantry (found by typing, charged on the diminishing
 * scale) — then the note rapide and a free-text custom note, offered on
 * every dish. In "add" mode (long press on a menu row) it also asks how many
 * and confirms with "Aggiungi" instead of "Salva". All the
 * selection rules and pricing come from @/lib/pos/variation-selection, the same
 * module the desktop dialog uses — only the chrome differs.
 */
export function VariationScreen({
  itemName,
  basePrice,
  dishIngredients,
  pantry,
  variationsAllowed,
  canEditPrice = false,
  initialModifiers = [],
  quickNotes = [],
  initialNotes = [],
  mode = "edit",
  available = 0,
  onClose,
  onConfirm,
}: {
  itemName: string;
  basePrice: number;
  dishIngredients: VariationOption[];
  pantry: VariationOption[];
  /** `allows_variations` on the dish; false makes this a price-only sheet */
  variationsAllowed: boolean;
  /** `override_price` permission — same gate as the desktop dialog */
  canEditPrice?: boolean;
  initialModifiers?: SelectedModifier[];
  /** Note rapide on offer, in display order */
  quickNotes?: string[];
  initialNotes?: string[];
  /** "add": a new line from a long press — quantity stepper, "Aggiungi" */
  mode?: "edit" | "add";
  /** "add" only: plain pieces of this dish already pending. Above 0 the
   *  variation converts 1…available of them instead of adding new ones */
  available?: number;
  onClose: () => void;
  onConfirm: (
    modifiers: SelectedModifier[],
    basePrice: number | null,
    notes: string[],
    /** Always 1 in "edit" mode */
    quantity: number,
  ) => void;
}) {
  const t = useT();
  const [state, setState] = useState<VariationState>(() =>
    seedVariations(initialModifiers),
  );
  // the custom note is whatever the line carries that is not a note rapida
  const [notes, setNotes] = useState<string[]>(
    () => splitLineNotes(initialNotes, quickNotes).quick,
  );
  const [customNote, setCustomNote] = useState(
    () => splitLineNotes(initialNotes, quickNotes).custom,
  );
  const converting = mode === "add" && available > 0;
  const [quantity, setQuantity] = useState(() =>
    converting ? available : 1,
  );
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const [priceText, setPriceText] = useState(() => basePrice.toFixed(2));
  // this screen has a text input, so the footer has to stay above the keyboard
  const keyboardInset = useKeyboardInset();

  const parsedPrice = Number.parseFloat(priceText);
  const priceValid = Number.isFinite(parsedPrice) && parsedPrice >= 0;
  const effectiveBase =
    canEditPrice && priceValid ? Math.round(parsedPrice * 100) / 100 : basePrice;
  const priceChanged = canEditPrice && effectiveBase !== basePrice;

  const selected = variationsToModifiers(dishIngredients, pantry, state);
  const { picked, matches, hiddenCount } = addablePantry(
    pantry,
    dishIngredients,
    state,
    query,
    MAX_SUGGESTIONS,
  );
  const { addedCount, linearExtras, surcharge, tapered, swapped, total } =
    variationPricePreview(effectiveBase, selected);

  // Togli first when the dish has ingredients of its own, else Aggiungi
  const [tab, setTab] = useState<VariationTab>(() =>
    dishIngredients.length > 0 ? "remove" : "add",
  );
  const removed = dishIngredients.filter((i) => state.removedIds.includes(i.id));
  function switchTab(next: VariationTab) {
    setTab(next);
    setQuery("");
  }

  // Picking a suggestion clears the box and keeps the keyboard up for the next
  function addSuggestion(id: string) {
    setState((s) => toggleAddition(s, id));
    setQuery("");
    searchRef.current?.focus();
  }

  const rowClass = (active: boolean, strike: boolean) =>
    cn(
      "flex min-h-14 items-center gap-2 rounded-xl border px-4 text-left text-base transition-colors",
      active
        ? strike
          ? REMOVED_TONE
          : ADDED_TONE
        : "text-foreground",
    );

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-background pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] pt-[env(safe-area-inset-top)]"
      style={keyboardInset ? { paddingBottom: keyboardInset } : undefined}
    >
      <header className="flex min-h-14 shrink-0 items-center gap-2 border-b bg-card px-2">
        <button
          type="button"
          aria-label={t("common.cancel")}
          onClick={onClose}
          className="flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground"
        >
          <X className="h-6 w-6" />
        </button>
        <h2 className="min-w-0 flex-1 truncate text-lg font-semibold">
          {itemName}
        </h2>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {!variationsAllowed && (
          <p className="mb-4 text-sm text-muted-foreground">
            {t("pos.variationsOff")} {t("pos.variationsOffHint")}
          </p>
        )}
        {variationsAllowed && (
          <section className="mb-5 flex flex-col gap-3">
            <VariationTabs
              value={tab}
              onChange={switchTab}
              removeCount={removed.length}
              addCount={picked.length}
              removeDisabled={dishIngredients.length === 0}
              size="lg"
            />
            <VariationSummary
              removed={removed}
              added={picked}
              onUndoRemoval={(id) => setState((s) => toggleRemoval(s, id))}
              onUndoAddition={(id) => setState((s) => toggleAddition(s, id))}
            />

            {tab === "remove" ? (
              <div className="grid grid-cols-2 gap-2">
                {dishIngredients.map((i) => {
                  const active = state.removedIds.includes(i.id);
                  return (
                    <button
                      key={i.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setState((s) => toggleRemoval(s, i.id))}
                      className={rowClass(active, true)}
                    >
                      <Minus className="h-4 w-4 shrink-0" />
                      <span className="min-w-0 flex-1 break-words leading-tight">
                        {i.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div>
                <div className="relative mb-2">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-600" />
                  <input
                    ref={searchRef}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && matches.length > 0) {
                        e.preventDefault();
                        addSuggestion(matches[0].id);
                      }
                    }}
                    placeholder={t("pos.searchIngredients")}
                    aria-label={t("pos.searchIngredientsAria")}
                    autoComplete="off"
                    enterKeyHint="done"
                    className="h-12 w-full rounded-xl border-2 border-emerald-600/50 bg-card pl-9 pr-3 text-base outline-none focus:border-emerald-600"
                  />
                </div>
                {query.trim() && (
                  <ul className="flex flex-col divide-y overflow-hidden rounded-xl border">
                    {matches.map((i) => (
                      <li key={i.id}>
                        <button
                          type="button"
                          onClick={() => addSuggestion(i.id)}
                          className="flex min-h-12 w-full items-center gap-2 px-4 text-left text-base active:bg-accent"
                        >
                          <Plus className={cn("h-4 w-4 shrink-0", ADD_ICON_TONE)} />
                          <span className="min-w-0 flex-1 truncate">{i.name}</span>
                          {i.price > 0 && (
                            <span className="shrink-0 text-sm tabular-nums text-muted-foreground">
                              +{formatMoney(i.price)}
                            </span>
                          )}
                        </button>
                      </li>
                    ))}
                    {matches.length === 0 && (
                      <li className="px-4 py-3 text-sm text-muted-foreground">
                        {t("pos.noIngredientsMatch", { query: query.trim() })}
                      </li>
                    )}
                    {hiddenCount > 0 && (
                      <li className="px-4 py-2 text-xs text-muted-foreground">
                        {t("pos.moreMatches", { count: hiddenCount })}
                      </li>
                    )}
                  </ul>
                )}
              </div>
            )}
          </section>
        )}

        {quickNotes.length > 0 && (
          <section className="mb-5">
            <h3 className="mb-2 font-semibold">{t("pos.notesSection")}</h3>
            <div className="flex flex-wrap gap-2">
              {quickNotes.map((n) => {
                const active = notes.includes(n);
                return (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      setNotes((ns) => toggleNote(ns, n, quickNotes))
                    }
                    className={cn(
                      "flex min-h-12 items-center rounded-xl border px-4 text-base transition-colors",
                      active
                        ? "border-primary bg-primary text-primary-foreground"
                        : "text-foreground",
                    )}
                  >
                    {n}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        <section className="mb-5">
          <label htmlFor="m-custom-note" className="mb-1 block font-semibold">
            {t("m.customNote")}
          </label>
          <p className="mb-2 text-sm text-muted-foreground">
            {t("m.customNoteHint")}
          </p>
          <input
            id="m-custom-note"
            value={customNote}
            onChange={(e) => setCustomNote(e.target.value)}
            maxLength={CUSTOM_NOTE_MAX}
            placeholder={t("m.customNotePlaceholder")}
            autoComplete="off"
            enterKeyHint="done"
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
            }}
            className="h-12 w-full rounded-xl border bg-card px-3 text-base outline-none focus:border-primary"
          />
          <p className="mt-1 text-right text-xs tabular-nums text-muted-foreground">
            {customNote.length}/{CUSTOM_NOTE_MAX}
          </p>
        </section>

        {converting && (
          <PiecePicker
            total={available}
            value={quantity}
            onChange={setQuantity}
          />
        )}
        {mode === "add" && !converting && (
          <section className="flex items-center justify-between gap-3">
            <span className="font-semibold">{t("m.quantity")}</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="−"
                disabled={quantity <= 1}
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="flex h-12 w-12 items-center justify-center rounded-xl border disabled:opacity-40"
              >
                <Minus className="h-5 w-5" />
              </button>
              <span className="w-10 text-center text-lg font-semibold tabular-nums">
                {quantity}
              </span>
              <button
                type="button"
                aria-label="+"
                onClick={() => setQuantity((q) => q + 1)}
                className="flex h-12 w-12 items-center justify-center rounded-xl border"
              >
                <Plus className="h-5 w-5" />
              </button>
            </div>
          </section>
        )}
      </div>

      <footer className="shrink-0 border-t bg-card p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        <div className="mb-2 flex flex-col gap-0.5 text-sm">
          <div className="flex items-center justify-between gap-3 text-muted-foreground">
            <label htmlFor={canEditPrice ? "m-base-price" : undefined}>
              {t("pos.base")}
            </label>
            {canEditPrice ? (
              <input
                id="m-base-price"
                type="number"
                inputMode="decimal"
                min={0}
                step={0.01}
                value={priceText}
                onChange={(e) => setPriceText(e.target.value)}
                aria-label={t("pos.unitPrice")}
                aria-invalid={!priceValid}
                className="h-11 w-28 rounded-xl border bg-card px-3 text-right text-base tabular-nums text-foreground outline-none focus:border-primary"
              />
            ) : (
              <span className="tabular-nums">{formatMoney(basePrice)}</span>
            )}
          </div>
          {addedCount > 0 && (
            <div className="flex justify-between text-muted-foreground">
              <span>
                {t("pos.added", { count: addedCount })}
                {(tapered || swapped) && (
                  <span className="ml-1 text-xs opacity-70">
                    {[
                      swapped && t("pos.swap"),
                      tapered && t("pos.diminishing"),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                )}
              </span>
              <span className="tabular-nums">
                {(tapered || swapped) && (
                  <span className="mr-1.5 text-xs line-through opacity-60">
                    {formatMoney(linearExtras)}
                  </span>
                )}
                +{formatMoney(surcharge)}
              </span>
            </div>
          )}
          <div className="flex justify-between text-base font-semibold">
            <span>{t("pos.total")}</span>
            <span className="tabular-nums">
              {mode === "add" && quantity > 1 && (
                <span className="mr-1.5 text-xs font-normal text-muted-foreground">
                  {quantity} × {formatMoney(total)}
                </span>
              )}
              {formatMoney((Math.round(total * 100) * quantity) / 100)}
            </span>
          </div>
        </div>
        {converting && (
          <div className="mb-2">
            <ConversionPreview
              count={quantity}
              total={available}
              modifiers={selected}
              notes={joinLineNotes(notes, customNote)}
            />
          </div>
        )}
        <button
          type="button"
          disabled={canEditPrice && !priceValid}
          onClick={() => {
            onConfirm(
              selected,
              priceChanged ? effectiveBase : null,
              joinLineNotes(notes, customNote),
              mode === "add" ? quantity : 1,
            );
            onClose();
          }}
          className="flex min-h-14 w-full items-center justify-center rounded-xl bg-primary text-base font-semibold text-primary-foreground disabled:opacity-50"
        >
          {converting
            ? t("uiab.var.applyTo", { count: quantity })
            : mode === "add"
            ? quantity > 1
              ? t("m.addToOrderCount", { count: quantity })
              : t("m.addToOrder")
            : t("common.save")}
        </button>
      </footer>
    </div>
  );
}
