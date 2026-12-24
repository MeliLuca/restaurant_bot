"use client";

import { Check, Minus, Plus, X } from "lucide-react";
import { formatMoney } from "@/lib/constants";
import { useT } from "@/lib/i18n/use-translation";
import type {
  PickedAddition,
  VariationOption,
} from "@/lib/pos/variation-selection";
import { cn } from "@/lib/utils";

/**
 * Shared chrome for the three variation editors (cassa dialog, phone A
 * screen, phone B sheet): a "Togli | Aggiungi" switch and a strip with every
 * change made so far. Each side has its own colour, everywhere it shows —
 * red for what comes off, green for what goes on — so a glance tells them
 * apart (2026-12-12: "Aggiungi" was easy to miss under the Togli list).
 */
export type VariationTab = "remove" | "add";

/** Classes for a selected ingredient, by side */
export const REMOVED_TONE =
  "border-destructive bg-destructive/10 text-destructive line-through";
export const ADDED_TONE = "border-emerald-600 bg-emerald-600 text-white";
/** Icon colour for an addable (not yet picked) pantry row */
export const ADD_ICON_TONE = "text-emerald-600 dark:text-emerald-400";

export function VariationTabs({
  value,
  onChange,
  removeCount,
  addCount,
  removeDisabled = false,
  size = "md",
}: {
  value: VariationTab;
  onChange: (tab: VariationTab) => void;
  removeCount: number;
  addCount: number;
  /** The dish has no ingredients of its own: nothing to take off */
  removeDisabled?: boolean;
  /** "lg" on phone A, where every target is a bit taller */
  size?: "md" | "lg";
}) {
  const t = useT();
  const tab = (
    key: VariationTab,
    label: string,
    count: number,
    disabled: boolean,
  ) => {
    const active = value === key;
    const remove = key === "remove";
    return (
      <button
        key={key}
        type="button"
        role="tab"
        aria-selected={active}
        disabled={disabled}
        onClick={() => onChange(key)}
        className={cn(
          // both sides look alike: coloured outline, faded fill of the same
          // colour; the open tab has the thick full-colour outline
          "flex flex-1 items-center justify-center gap-2 rounded-lg px-3 font-semibold transition-colors disabled:opacity-40",
          size === "lg" ? "min-h-14 text-lg" : "min-h-12 text-base",
          remove
            ? active
              ? "border-[3px] border-destructive bg-destructive/15 text-destructive"
              : "border-2 border-destructive/50 bg-destructive/10 text-destructive"
            : active
              ? "border-[3px] border-emerald-600 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
              : "border-2 border-emerald-600/40 bg-emerald-500/5 text-emerald-700 dark:text-emerald-400",
        )}
      >
        {remove ? (
          <Minus className="h-5 w-5 shrink-0" />
        ) : (
          <Plus className="h-5 w-5 shrink-0" />
        )}
        <span>{label}</span>
        {count > 0 && (
          <span
            className={cn(
              "min-w-6 rounded-full px-1.5 text-sm leading-6 tabular-nums",
              remove ? "bg-destructive text-white" : "bg-emerald-600 text-white",
            )}
          >
            {count}
          </span>
        )}
      </button>
    );
  };

  return (
    <div role="tablist" className="flex gap-2">
      {tab("remove", t("pos.removeSection"), removeCount, removeDisabled)}
      {tab("add", t("pos.addSection"), addCount, false)}
    </div>
  );
}

/**
 * Every change so far, whichever tab is open: removals red and struck
 * through, add-ons green with their price. Tap one to undo it. An add-on also
 * carries "Abbondante": on, the ingredient is on the dish twice and charged so.
 */
export function VariationSummary({
  removed,
  added,
  onUndoRemoval,
  onUndoAddition,
  onToggleDouble,
}: {
  removed: VariationOption[];
  added: PickedAddition[];
  onUndoRemoval: (id: string) => void;
  onUndoAddition: (id: string) => void;
  onToggleDouble: (id: string) => void;
}) {
  const t = useT();
  if (removed.length === 0 && added.length === 0) return null;
  const pill =
    "inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors";
  return (
    <div className="flex flex-wrap gap-1.5">
      {removed.map((i) => (
        <button
          key={`r-${i.id}`}
          type="button"
          onClick={() => onUndoRemoval(i.id)}
          className={cn(pill, REMOVED_TONE)}
        >
          <Minus className="h-3.5 w-3.5 shrink-0" />
          <span>{i.name}</span>
          <X className="h-3.5 w-3.5 shrink-0 opacity-70" />
        </button>
      ))}
      {added.map((i) => (
        // two halves of one pill, apart enough that a hurried "Abbondante"
        // doesn't take the ingredient off
        <span key={`a-${i.id}`} className="inline-flex max-w-full gap-2">
          <button
            type="button"
            onClick={() => onUndoAddition(i.id)}
            className={cn(
              pill,
              ADDED_TONE,
              "min-w-0 text-left",
              i.canDouble && "rounded-r-md",
            )}
          >
            <Plus className="h-3.5 w-3.5 shrink-0" />
            <span className="min-w-0 break-words">{i.name}</span>
            {i.price > 0 && (
              <span className="text-xs tabular-nums opacity-80">
                +{formatMoney(i.price)}
              </span>
            )}
            <X className="h-3.5 w-3.5 shrink-0 opacity-80" />
          </button>
          {i.canDouble && (
            <button
              type="button"
              aria-pressed={i.doubled}
              aria-label={t("pos.abundantAria", { name: i.name })}
              onClick={() => onToggleDouble(i.id)}
              className={cn(
                pill,
                "shrink-0 rounded-l-md font-semibold",
                i.doubled
                  ? ADDED_TONE
                  : "border-emerald-600 bg-card text-emerald-700 dark:text-emerald-400",
              )}
            >
              {i.doubled && <Check className="h-3.5 w-3.5 shrink-0" />}
              {t("pos.abundant")}
            </button>
          )}
        </span>
      ))}
    </div>
  );
}
