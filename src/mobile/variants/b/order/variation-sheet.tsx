"use client";

import { ConversionPreview, PiecePicker } from "@/mobile/variants/shared/piece-picker";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronDown, Minus, Plus, Search, X } from "lucide-react";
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
import type { SelectedModifier } from "@/stores/ticket-store";

/** Suggestions under the search box; typing more narrows past the rest. */
const MAX_SUGGESTIONS = 8;
/** Custom note textarea: grows from 2 to 5 rows of text-base (24px) */
const NOTE_LINE_PX = 24;
const NOTE_MAX_ROWS = 5;

export type VariationSheetProps = {
  itemName: string;
  basePrice: number;
  dishIngredients: VariationOption[];
  pantry: VariationOption[];
  /** `allows_variations` on the dish; false makes this a price/notes sheet */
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
};

/**
 * Variant B variation editor: the same props, selection rules and pricing as
 * variant A's full-screen VariationScreen (all from
 * @/lib/pos/variation-selection), as a bottom sheet. The dish's own
 * ingredients are open; the pantry, the notes and the price are collapsed
 * behind a tap-to-expand header unless they already hold something. Closes on
 * X or confirm only — a stray tap on the backdrop must not drop edits.
 */
export function VariationSheetB({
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
}: VariationSheetProps) {
  const t = useT();
  const [state, setState] = useState<VariationState>(() =>
    seedVariations(initialModifiers),
  );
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
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const [priceText, setPriceText] = useState(() => basePrice.toFixed(2));
  const keyboardInset = useKeyboardInset();

  const hasRemoveSection = variationsAllowed && dishIngredients.length > 0;
  // Collapsed unless it already holds something, or nothing comes before it
  const [addOpen, setAddOpen] = useState(
    () => initialModifiers.some((m) => !m.isRemoval) || !hasRemoveSection,
  );
  // notes open by default: the note was one of the user's frictions, so it
  // must never be a hidden extra tap (2026-12-11)
  const [notesOpen, setNotesOpen] = useState(true);
  const [priceOpen, setPriceOpen] = useState(false);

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
  const notesCount = notes.length + (customNote.trim() ? 1 : 0);

  // Custom note grows with its text, 2 → 5 rows, then scrolls inside
  useLayoutEffect(() => {
    const el = noteRef.current;
    if (!el) return;
    el.style.height = "auto";
    const max = NOTE_LINE_PX * NOTE_MAX_ROWS + 18; // + py-2 and border
    el.style.height = `${Math.min(el.scrollHeight + 2, max)}px`;
  }, [customNote, notesOpen]);

  // Keep the note above the keyboard as it opens/resizes
  useEffect(() => {
    const el = noteRef.current;
    if (el && document.activeElement === el) {
      el.scrollIntoView({ block: "center" });
    }
  }, [keyboardInset]);

  // While the note is focused, follow any viewport resize (keyboard opening
  // in a WebView that resizes the layout instead of reporting an inset)
  function followNote(el: HTMLTextAreaElement) {
    const recenter = () => el.scrollIntoView({ block: "center" });
    window.setTimeout(recenter, 300);
    const vv = window.visualViewport;
    window.addEventListener("resize", recenter);
    vv?.addEventListener("resize", recenter);
    el.addEventListener(
      "blur",
      () => {
        window.removeEventListener("resize", recenter);
        vv?.removeEventListener("resize", recenter);
      },
      { once: true },
    );
  }

  function addSuggestion(id: string) {
    setState((s) => toggleAddition(s, id));
    setQuery("");
    searchRef.current?.focus();
  }

  const rowClass = (active: boolean, strike: boolean) =>
    cn(
      "flex min-h-11 items-center gap-2 rounded-lg border px-3 text-left text-base transition-colors",
      active
        ? strike
          ? "border-destructive bg-destructive/10 text-destructive line-through"
          : "border-primary bg-primary text-primary-foreground"
        : "bg-card text-foreground",
    );

  const sectionHeader = (
    label: string,
    open: boolean,
    toggle: () => void,
    count: number,
    extra?: React.ReactNode,
  ) => (
    <button
      type="button"
      aria-expanded={open}
      onClick={toggle}
      className="flex min-h-11 w-full items-center gap-2 text-left"
    >
      <span className="font-semibold">{label}</span>
      {count > 0 && (
        <span className="rounded-full bg-primary px-2 text-xs font-semibold leading-5 text-primary-foreground tabular-nums">
          {count}
        </span>
      )}
      {extra}
      <ChevronDown
        className={cn(
          "ml-auto h-5 w-5 shrink-0 text-muted-foreground transition-transform",
          open && "rotate-180",
        )}
      />
    </button>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col justify-end bg-black/50 pt-[env(safe-area-inset-top)]"
      style={keyboardInset ? { paddingBottom: keyboardInset } : undefined}
    >
      <div
        role="dialog"
        aria-label={itemName}
        className={cn(
          "flex min-h-0 flex-col overflow-hidden rounded-t-2xl bg-background pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] shadow-xl",
          keyboardInset ? "max-h-full" : "max-h-[85%]",
        )}
      >
        <header className="flex shrink-0 items-center gap-1 border-b px-1 py-1">
          <h2 className="min-w-0 flex-1 truncate px-2 text-base font-semibold">
            {itemName}
          </h2>
          <button
            type="button"
            aria-label={t("common.cancel")}
            onClick={onClose}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground"
          >
            <X className="h-6 w-6" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
          {!variationsAllowed && (
            <p className="pt-2 text-sm text-muted-foreground">
              {t("pos.variationsOff")} {t("pos.variationsOffHint")}
            </p>
          )}

          {hasRemoveSection && (
            <section className="border-b pb-3">
              <h3 className="flex min-h-11 items-center font-semibold">
                {t("pos.removeSection")}
              </h3>
              <div className="grid grid-cols-2 gap-1.5">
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
            </section>
          )}

          {variationsAllowed && (
            <section className="border-b pb-1">
              {sectionHeader(
                t("pos.addSection"),
                addOpen,
                () => setAddOpen((o) => !o),
                picked.length,
              )}
              {/* picked add-ons stay visible even while collapsed */}
              {picked.length > 0 && (
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {picked.map((i) => (
                    <button
                      key={i.id}
                      type="button"
                      aria-pressed
                      onClick={() => setState((s) => toggleAddition(s, i.id))}
                      className={cn(rowClass(true, false), "pr-2")}
                    >
                      <Plus className="h-4 w-4 shrink-0" />
                      <span className="min-w-0">{i.name}</span>
                      {i.price > 0 && (
                        <span className="shrink-0 text-sm tabular-nums opacity-80">
                          +{formatMoney(i.price)}
                        </span>
                      )}
                      <X className="h-4 w-4 shrink-0 opacity-80" />
                    </button>
                  ))}
                </div>
              )}
              {addOpen && (
                <div className="pb-2">
                  <div className="relative mb-1.5">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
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
                      className="h-11 w-full rounded-lg border bg-card pl-9 pr-3 text-base outline-none focus:border-primary"
                    />
                  </div>
                  {query.trim() && (
                    <ul className="flex flex-col divide-y overflow-hidden rounded-lg border">
                      {matches.map((i) => (
                        <li key={i.id}>
                          <button
                            type="button"
                            onClick={() => addSuggestion(i.id)}
                            className="flex min-h-11 w-full items-center gap-2 px-3 text-left text-base active:bg-accent"
                          >
                            <Plus className="h-4 w-4 shrink-0 text-muted-foreground" />
                            <span className="min-w-0 flex-1 truncate">
                              {i.name}
                            </span>
                            {i.price > 0 && (
                              <span className="shrink-0 text-sm tabular-nums text-muted-foreground">
                                +{formatMoney(i.price)}
                              </span>
                            )}
                          </button>
                        </li>
                      ))}
                      {matches.length === 0 && (
                        <li className="px-3 py-2.5 text-sm text-muted-foreground">
                          {t("pos.noIngredientsMatch", { query: query.trim() })}
                        </li>
                      )}
                      {hiddenCount > 0 && (
                        <li className="px-3 py-2 text-xs text-muted-foreground">
                          {t("pos.moreMatches", { count: hiddenCount })}
                        </li>
                      )}
                    </ul>
                  )}
                </div>
              )}
            </section>
          )}

          <section className="border-b pb-1">
            {sectionHeader(
              t("uiab.bOrder.notes"),
              notesOpen,
              () => setNotesOpen((o) => !o),
              notesCount,
            )}
            {!notesOpen && notesCount > 0 && (
              <p className="mb-2 break-words text-sm text-muted-foreground">
                {joinLineNotes(notes, customNote).join(" · ")}
              </p>
            )}
            {notesOpen && (
              <div className="pb-2">
                {quickNotes.length > 0 && (
                  <div className="mb-2 flex flex-wrap gap-1.5">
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
                            "flex min-h-11 items-center rounded-lg border px-3 text-base transition-colors",
                            active
                              ? "border-primary bg-primary text-primary-foreground"
                              : "bg-card text-foreground",
                          )}
                        >
                          {n}
                        </button>
                      );
                    })}
                  </div>
                )}
                <label
                  htmlFor="mb-custom-note"
                  className="mb-1 block text-sm font-medium text-muted-foreground"
                >
                  {t("m.customNote")}
                </label>
                <textarea
                  id="mb-custom-note"
                  ref={noteRef}
                  rows={2}
                  value={customNote}
                  // one row on the slip: no newlines, Enter closes the keyboard
                  onChange={(e) =>
                    setCustomNote(e.target.value.replace(/[\r\n]+/g, " "))
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      e.currentTarget.blur();
                    }
                  }}
                  onFocus={(e) => followNote(e.currentTarget)}
                  maxLength={CUSTOM_NOTE_MAX}
                  placeholder={t("m.customNotePlaceholder")}
                  autoComplete="off"
                  enterKeyHint="done"
                  className="block w-full resize-none rounded-lg border bg-card px-3 py-2 text-base leading-6 outline-none focus:border-primary"
                />
                <p className="mt-0.5 flex justify-between gap-2 text-xs text-muted-foreground">
                  <span>{t("m.customNoteHint")}</span>
                  <span className="shrink-0 tabular-nums">
                    {customNote.length}/{CUSTOM_NOTE_MAX}
                  </span>
                </p>
              </div>
            )}
          </section>

          {canEditPrice && (
            <section className="border-b pb-1">
              {sectionHeader(
                t("pos.unitPrice"),
                priceOpen,
                () => setPriceOpen((o) => !o),
                0,
                <span
                  className={cn(
                    "ml-1 text-sm tabular-nums",
                    priceChanged ? "font-semibold text-primary" : "text-muted-foreground",
                  )}
                >
                  {formatMoney(effectiveBase)}
                </span>,
              )}
              {(priceOpen || !priceValid) && (
                <div className="flex items-center justify-between gap-3 pb-2 text-sm text-muted-foreground">
                  <label htmlFor="mb-base-price">{t("pos.base")}</label>
                  <input
                    id="mb-base-price"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step={0.01}
                    value={priceText}
                    onChange={(e) => setPriceText(e.target.value)}
                    aria-label={t("pos.unitPrice")}
                    aria-invalid={!priceValid}
                    className="h-11 w-28 rounded-lg border bg-card px-3 text-right text-base tabular-nums text-foreground outline-none focus:border-primary"
                  />
                </div>
              )}
            </section>
          )}

          {addedCount > 0 && (
            <div className="flex justify-between pt-2 text-sm text-muted-foreground">
              <span>
                {t("pos.base")} {formatMoney(effectiveBase)} ·{" "}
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
              <span className="shrink-0 tabular-nums">
                {(tapered || swapped) && (
                  <span className="mr-1.5 text-xs line-through opacity-60">
                    {formatMoney(linearExtras)}
                  </span>
                )}
                +{formatMoney(surcharge)}
              </span>
            </div>
          )}
        </div>

        {converting && (
          <div className="flex shrink-0 flex-col gap-2 border-t bg-card px-3 pt-2">
            <PiecePicker
              total={available}
              value={quantity}
              onChange={setQuantity}
            />
            <ConversionPreview
              count={quantity}
              total={available}
              modifiers={selected}
              notes={joinLineNotes(notes, customNote)}
            />
          </div>
        )}
        <footer className="flex shrink-0 items-center gap-2 border-t bg-card p-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))]">
          {mode === "add" && !converting && (
            <div className="flex items-center">
              <button
                type="button"
                aria-label="−"
                disabled={quantity <= 1}
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="flex h-11 w-11 items-center justify-center rounded-lg border disabled:opacity-40"
              >
                <Minus className="h-5 w-5" />
              </button>
              <span
                aria-label={t("m.quantity")}
                className="w-8 text-center text-lg font-semibold tabular-nums"
              >
                {quantity}
              </span>
              <button
                type="button"
                aria-label="+"
                onClick={() => setQuantity((q) => q + 1)}
                className="flex h-11 w-11 items-center justify-center rounded-lg border"
              >
                <Plus className="h-5 w-5" />
              </button>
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
            className="flex min-h-12 flex-1 items-center justify-between gap-2 rounded-xl bg-primary px-4 text-base font-semibold text-primary-foreground disabled:opacity-50"
          >
            <span>
              {converting
                ? t("uiab.var.applyTo", { count: quantity })
                : mode === "add"
                ? quantity > 1
                  ? t("m.addToOrderCount", { count: quantity })
                  : t("m.addToOrder")
                : t("common.save")}
            </span>
            <span className="tabular-nums">
              {formatMoney((Math.round(total * 100) * (mode === "add" ? quantity : 1)) / 100)}
            </span>
          </button>
        </footer>
      </div>
    </div>
  );
}
