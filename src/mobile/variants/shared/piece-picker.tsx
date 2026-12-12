"use client";

import { Check, Minus, Plus } from "lucide-react";
import type { SelectedModifier } from "@/stores/ticket-store";
import { useT } from "@/lib/i18n/use-translation";
import { cn } from "@/lib/utils";
import { useVarMode } from "@/mobile/variants/var-mode-store";

/**
 * How many of the dish's plain pieces already on the order a long-press
 * variation applies to (spec 2026-12-12-variazione-su-pezzi). V1: a stepper
 * that starts at all of them. V2: one box per piece, all ticked. The pieces
 * are identical, so both only ever produce a count, 1…total.
 */
export function PiecePicker({
  total,
  value,
  onChange,
}: {
  total: number;
  value: number;
  onChange: (count: number) => void;
}) {
  const t = useT();
  const varMode = useVarMode();

  if (varMode === "V2") {
    return (
      <section className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-3">
          <span className="font-semibold">{t("m.quantity")}</span>
          <span className="text-sm tabular-nums text-muted-foreground">
            {t("uiab.var.piecesOf", { count: value, total })}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {Array.from({ length: total }, (_, i) => {
            const ticked = i < value;
            // the last ticked box stays: a variation applies to at least one
            const locked = ticked && value === 1;
            return (
              <button
                key={i}
                type="button"
                role="checkbox"
                aria-checked={ticked}
                aria-label={t("uiab.var.piece", { n: i + 1 })}
                disabled={locked}
                onClick={() => onChange(ticked ? value - 1 : value + 1)}
                className={cn(
                  "flex h-12 min-w-12 items-center justify-center gap-1 rounded-xl border px-3 text-base font-semibold tabular-nums",
                  ticked
                    ? "border-primary bg-primary text-primary-foreground"
                    : "text-foreground",
                  locked && "opacity-80",
                )}
              >
                {ticked && <Check className="h-4 w-4" />}
                {i + 1}
              </button>
            );
          })}
        </div>
      </section>
    );
  }

  return (
    <section className="flex items-center justify-between gap-3">
      <span className="flex flex-col">
        <span className="font-semibold">{t("m.quantity")}</span>
        <span className="text-sm text-muted-foreground">
          {t("uiab.var.ofInOrder", { total })}
        </span>
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label="−"
          disabled={value <= 1}
          onClick={() => onChange(Math.max(1, value - 1))}
          className="flex h-12 w-12 items-center justify-center rounded-xl border disabled:opacity-40"
        >
          <Minus className="h-5 w-5" />
        </button>
        <span className="w-10 text-center text-lg font-semibold tabular-nums">
          {value}
        </span>
        <button
          type="button"
          aria-label="+"
          disabled={value >= total}
          onClick={() => onChange(Math.min(total, value + 1))}
          className="flex h-12 w-12 items-center justify-center rounded-xl border disabled:opacity-40"
        >
          <Plus className="h-5 w-5" />
        </button>
      </div>
    </section>
  );
}

/** "2 × − FUNGHI · 1 × normale": what the order will hold after confirming */
export function ConversionPreview({
  count,
  total,
  modifiers,
  notes,
}: {
  count: number;
  total: number;
  modifiers: SelectedModifier[];
  notes: string[];
}) {
  const t = useT();
  const change = [
    ...modifiers.map(
      (m) => `${m.isRemoval ? "−" : "+"} ${m.name.toUpperCase()}`,
    ),
    ...notes,
  ].join(", ");
  const rest = total - count;
  return (
    <p className="text-sm font-medium" aria-live="polite">
      {count} × {change || "—"}
      {rest > 0 && (
        <span className="text-muted-foreground">
          {" · "}
          {rest} × {t("uiab.var.plain")}
        </span>
      )}
    </p>
  );
}
