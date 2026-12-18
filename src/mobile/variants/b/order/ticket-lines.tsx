"use client";

import { PauseButton } from "@/components/parked/pause-button";
import type { ReactNode } from "react";
import { useState } from "react";
import { Minus, Plus, Trash2, X } from "lucide-react";
import { formatMoney } from "@/lib/constants";
import { useT } from "@/lib/i18n/use-translation";
import { LinePressArea } from "@/mobile/components/line-press-area";
import { cn } from "@/lib/utils";
import {
  lineUnitPrice,
  useTicketStore,
  type TicketLine,
} from "@/stores/ticket-store";

/**
 * Variant B review sheet: same data and actions as variant A's
 * TicketLinesSheet, but the dish is the loudest thing on each row and the
 * controls (−, qty, +, Variazioni, trash) appear only on the tapped row —
 * the desktop Cassa's tap-line action bar. Tap the row again to close it,
 * another row to move it.
 */
export function TicketLinesSheetB({
  onClose,
  onEditModifiers,
  canEditLine,
  total,
  busy,
  onSend,
  onPause,
  top,
}: {
  onClose: () => void;
  onEditModifiers: (line: TicketLine) => void;
  canEditLine: (menuItemId: string) => boolean;
  total: number;
  busy: boolean;
  onSend: () => void;
  onPause: () => void;
  /** Above the lines — the take-away name box */
  top?: ReactNode;
}) {
  const t = useT();
  const lines = useTicketStore((s) => s.lines);
  const setQuantity = useTicketStore((s) => s.setQuantity);
  const removeItem = useTicketStore((s) => s.removeItem);
  const repeatLine = useTicketStore((s) => s.repeatLine);
  const [activeId, setActiveId] = useState<string | null>(null);

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-background pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] pt-[env(safe-area-inset-top)]">
      <header className="flex h-12 shrink-0 items-center gap-1 border-b bg-card px-1">
        <button
          type="button"
          aria-label={t("common.close")}
          onClick={onClose}
          className="flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground"
        >
          <X className="h-6 w-6" />
        </button>
        <h2 className="flex-1 text-base font-semibold">{t("m.reviewRound")}</h2>
      </header>

      {top}

      <ul className="min-h-0 flex-1 divide-y overflow-y-auto">
        {lines.length === 0 && (
          <li className="p-4 text-muted-foreground">{t("m.emptyTicket")}</li>
        )}
        {lines.map((l) => {
          const active = activeId === l.lineId;
          return (
            <li key={l.lineId} className={cn(active && "bg-accent/60")}>
              <LinePressArea
                onLongPress={
                  canEditLine(l.menuItemId)
                    ? () => onEditModifiers(l)
                    : undefined
                }
              >
                <button
                  type="button"
                  aria-expanded={active}
                  onClick={(e) => {
                    setActiveId(active ? null : l.lineId);
                    // a bar opened on a bottom row must not hide under the footer
                    const row = e.currentTarget.closest("li");
                    if (!active && row) {
                      requestAnimationFrame(() =>
                        row.scrollIntoView({ block: "nearest" }),
                      );
                    }
                  }}
                  className="flex w-full items-start gap-2 px-3 py-2.5 text-left"
                >
                  <span className="w-8 shrink-0 pt-px text-base font-semibold tabular-nums text-muted-foreground">
                    {l.quantity}×
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-base font-medium leading-snug">
                      {l.name}
                    </span>
                    {l.ingredients && (
                      <span className="text-sm leading-snug text-muted-foreground">
                        {l.ingredients}
                      </span>
                    )}
                    {l.modifiers.map((m) => (
                      <span
                        key={`${m.ingredientId}:${m.isRemoval}`}
                        className={cn(
                          "flex justify-between gap-2 text-sm leading-snug",
                          m.isRemoval ? "text-destructive" : "text-foreground",
                        )}
                      >
                        <span className="min-w-0 break-words">
                          {m.isRemoval ? "− " : "+ "}
                          {m.name}
                        </span>
                        {m.priceAdjustment > 0 && (
                          <span className="shrink-0 tabular-nums text-muted-foreground">
                            +{formatMoney(m.priceAdjustment)}
                          </span>
                        )}
                      </span>
                    ))}
                    {l.notes?.map((n) => (
                      <span
                        key={`note:${n}`}
                        className="break-words text-sm italic leading-snug text-foreground"
                      >
                        {n}
                      </span>
                    ))}
                  </span>
                  <span className="shrink-0 pt-px text-base font-semibold tabular-nums">
                    {formatMoney(lineUnitPrice(l) * l.quantity)}
                  </span>
                </button>
              </LinePressArea>

              {active && (
                <div className="flex items-center gap-1 px-2 pb-2">
                  <button
                    type="button"
                    aria-label={t("pos.decrease", { name: l.name })}
                    onClick={() => {
                      if (l.quantity <= 1) setActiveId(null);
                      setQuantity(l.lineId, l.quantity - 1);
                    }}
                    className="flex h-11 w-11 items-center justify-center rounded-lg border bg-card"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="w-8 text-center text-base font-semibold tabular-nums">
                    {l.quantity}
                  </span>
                  <button
                    type="button"
                    aria-label={
                      l.coperto
                        ? t("pos.increase", { name: l.name })
                        : `${t("uiab.var.repeat")} ${l.name}`
                    }
                    // one row = one piece: "+" adds another piece just like
                    // this row, right below it; the coperto keeps a count
                    onClick={() => repeatLine(l.lineId)}
                    className="flex h-11 w-11 items-center justify-center rounded-lg border bg-card"
                  >
                    <Plus className="h-4 w-4" />
                  </button>

                  {canEditLine(l.menuItemId) && (
                    <button
                      type="button"
                      onClick={() => onEditModifiers(l)}
                      className="ml-1 min-h-11 rounded-lg border bg-card px-3 text-sm font-medium text-primary"
                    >
                      {t("m.variations")}
                    </button>
                  )}

                  <button
                    type="button"
                    aria-label={t("pos.remove", { name: l.name })}
                    onClick={() => {
                      setActiveId(null);
                      removeItem(l.lineId);
                    }}
                    className="ml-auto flex h-11 w-11 items-center justify-center rounded-lg text-destructive"
                  >
                    <Trash2 className="h-5 w-5" />
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {lines.length > 0 && (
        <footer className="shrink-0 border-t bg-card p-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))]">
          <div className="mb-2 flex justify-between px-1 text-base font-semibold">
            <span>{t("pos.total")}</span>
            <span className="tabular-nums">{formatMoney(total)}</span>
          </div>
          <div className="flex gap-2">
            <PauseButton onClick={onPause} disabled={busy} />
            <button
              type="button"
              disabled={busy}
              onClick={onSend}
              className="flex min-h-12 flex-1 items-center justify-center rounded-xl bg-primary text-base font-semibold text-primary-foreground disabled:opacity-50"
            >
              {t("pos.sendToKitchenBtn")}
            </button>
          </div>
        </footer>
      )}
    </div>
  );
}
