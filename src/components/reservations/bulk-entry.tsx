"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, Plus, Trash2, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createReservation } from "@/lib/api";
import type { TableTag } from "@/lib/database.types";
import { useLangStore } from "@/lib/i18n/store";
import { useT } from "@/lib/i18n/use-translation";
import {
  emptyRow,
  isEmptyRow,
  parseBulkRows,
  type BulkField,
  type BulkRow,
} from "@/lib/reservations/bulk-rows";
import { cn } from "@/lib/utils";

const START_ROWS = 5;

interface BulkEntryProps {
  /** "YYYY-MM-DD": every row is booked on this day */
  day: string;
  onDayChange: (day: string) => void;
  tags: TableTag[];
  /** null = back without saving; ids = saved, go arrange the floor */
  onDone: (savedIds: string[] | null) => void;
}

/**
 * "Lista prenotazioni": the planner types many bookings as rows, saves them
 * unassigned, then the page opens the usual assignment preview.
 * The phone is never required here: it can be added later from Modifica.
 */
export function BulkEntry({ day, onDayChange, tags, onDone }: BulkEntryProps) {
  const t = useT();
  const lang = useLangStore((s) => s.lang);
  const [rows, setRows] = useState<BulkRow[]>(() =>
    Array.from({ length: START_ROWS }, () => emptyRow()),
  );
  /** Shown only after a save attempt, so typing isn't greeted by red */
  const [showErrors, setShowErrors] = useState(false);
  /** Server errors per row key, from the last save */
  const [failed, setFailed] = useState<Map<string, string>>(new Map());
  const [busy, setBusy] = useState(false);
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const nameRefs = useRef(new Map<string, HTMLInputElement>());

  useEffect(() => {
    if (!focusKey) return;
    nameRefs.current.get(focusKey)?.focus();
    setFocusKey(null);
  }, [focusKey]);

  const { valid, errors } = parseBulkRows(rows, day);
  const dayLabel = new Date(`${day}T12:00:00`).toLocaleDateString(lang === "it" ? "it-IT" : "en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  function patch(key: string, change: Partial<BulkRow>) {
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...change } : r)));
    if (failed.has(key)) {
      setFailed((f) => {
        const next = new Map(f);
        next.delete(key);
        return next;
      });
    }
  }

  function addRow() {
    const row = emptyRow(rows[rows.length - 1]?.time ?? "");
    setRows((rs) => [...rs, row]);
    setFocusKey(row.key);
  }

  function removeRow(key: string) {
    setRows((rs) => {
      const next = rs.filter((r) => r.key !== key);
      return next.length > 0 ? next : [emptyRow()];
    });
  }

  function toggleTag(key: string, id: string) {
    const row = rows.find((r) => r.key === key);
    if (!row) return;
    patch(key, {
      tagIds: row.tagIds.includes(id) ? row.tagIds.filter((x) => x !== id) : [...row.tagIds, id],
    });
  }

  function onEnter(e: React.KeyboardEvent, key: string) {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const i = rows.findIndex((r) => r.key === key);
    if (i === rows.length - 1) addRow();
    else setFocusKey(rows[i + 1].key);
  }

  async function save() {
    if (busy) return;
    setShowErrors(true);
    if (errors.size > 0) return void toast.error(t("reservations.bulkFixRows"));
    if (valid.length === 0) return void toast.error(t("reservations.bulkNothing"));

    setBusy(true);
    const ids: string[] = [];
    const savedKeys = new Set<string>();
    const nextFailed = new Map<string, string>();
    for (const r of valid) {
      try {
        ids.push(
          await createReservation({
            customerName: r.customerName,
            partySize: r.partySize,
            reservedAt: r.reservedAt,
            phone: r.phone,
            tagIds: r.tagIds,
            notes: r.notes,
            tableIds: [],
          }),
        );
        savedKeys.add(r.key);
      } catch (e) {
        nextFailed.set(r.key, e instanceof Error ? e.message : t("floor.couldNotSave"));
      }
    }
    setBusy(false);

    if (nextFailed.size === 0) return onDone(ids);
    toast.error(t("reservations.bulkPartial", { saved: ids.length, failed: nextFailed.size }));
    setFailed(nextFailed);
    setRows((rs) => rs.filter((r) => !savedKeys.has(r.key)));
  }

  const chip = (active: boolean) =>
    cn(
      "flex h-9 items-center rounded-full border px-3 text-sm transition-colors",
      active
        ? "border-primary bg-primary text-primary-foreground"
        : "text-muted-foreground hover:bg-accent",
    );
  const bad = (key: string, field: BulkField) =>
    showErrors && errors.get(key)?.includes(field)
      ? "border-destructive ring-1 ring-destructive"
      : "";

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="ghost" size="sm" className="h-9" onClick={() => onDone(null)}>
          <ArrowLeft className="mr-1 h-4 w-4" /> {t("reservations.backToList")}
        </Button>
        <h2 className="text-lg font-semibold">{t("reservations.bulkTitle")}</h2>
        <Input
          type="date"
          className="ml-2 h-10 w-44"
          value={day}
          aria-label={t("floor.date")}
          disabled={busy}
          onChange={(e) => e.target.value && onDayChange(e.target.value)}
        />
        <span className="text-sm capitalize text-muted-foreground">{dayLabel}</span>
      </div>
      <p className="text-sm text-muted-foreground">{t("reservations.bulkHint")}</p>

      <div className="min-h-0 flex-1 overflow-y-auto rounded-xl border">
        <table className="w-full text-sm">
          <thead className="sticky top-0 z-10 bg-background text-left text-xs text-muted-foreground">
            <tr className="border-b">
              <th className="w-8 px-2 py-2">#</th>
              <th className="min-w-[10rem] px-2 py-2">{t("floor.customerName")}</th>
              <th className="w-24 px-2 py-2">{t("reservations.people")}</th>
              <th className="w-32 px-2 py-2">{t("floor.time")}</th>
              {tags.length > 0 && <th className="px-2 py-2">{t("reservations.needs")}</th>}
              <th className="w-44 px-2 py-2">{t("reservations.phoneOptional")}</th>
              <th className="min-w-[10rem] px-2 py-2">{t("floor.notesOptional")}</th>
              <th className="w-12" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const serverError = failed.get(r.key);
              const incomplete = showErrors && errors.has(r.key);
              return (
                <tr
                  key={r.key}
                  className={cn(
                    "border-b align-top last:border-b-0",
                    (incomplete || serverError) && "bg-destructive/5",
                    isEmptyRow(r) && "opacity-70 focus-within:opacity-100",
                  )}
                >
                  <td className="px-2 py-3 text-xs text-muted-foreground">{i + 1}</td>
                  <td className="px-2 py-2">
                    <Input
                      ref={(el) => {
                        if (el) nameRefs.current.set(r.key, el);
                        else nameRefs.current.delete(r.key);
                      }}
                      className={cn("h-10", bad(r.key, "name"))}
                      value={r.name}
                      aria-label={`${t("floor.customerName")} ${i + 1}`}
                      placeholder={t("floor.customerNamePlaceholder")}
                      onChange={(e) => patch(r.key, { name: e.target.value })}
                      onKeyDown={(e) => onEnter(e, r.key)}
                    />
                    {serverError && (
                      <p className="mt-1 text-xs text-destructive">{serverError}</p>
                    )}
                  </td>
                  <td className="px-2 py-2">
                    <Input
                      className={cn("h-10", bad(r.key, "party"))}
                      inputMode="numeric"
                      value={r.party}
                      aria-label={`${t("reservations.people")} ${i + 1}`}
                      onChange={(e) => patch(r.key, { party: e.target.value })}
                      onKeyDown={(e) => onEnter(e, r.key)}
                    />
                  </td>
                  <td className="px-2 py-2">
                    <Input
                      type="time"
                      step={900}
                      className={cn("h-10", bad(r.key, "time"))}
                      value={r.time}
                      aria-label={`${t("floor.time")} ${i + 1}`}
                      onChange={(e) => patch(r.key, { time: e.target.value })}
                      onKeyDown={(e) => onEnter(e, r.key)}
                    />
                  </td>
                  {tags.length > 0 && (
                    <td className="px-2 py-2">
                      <div className="flex flex-wrap gap-1.5">
                        {tags.map((tg) => (
                          <button
                            key={tg.id}
                            type="button"
                            aria-pressed={r.tagIds.includes(tg.id)}
                            onClick={() => toggleTag(r.key, tg.id)}
                            className={chip(r.tagIds.includes(tg.id))}
                          >
                            {tg.name}
                            {tg.is_mandatory && " *"}
                          </button>
                        ))}
                      </div>
                    </td>
                  )}
                  <td className="px-2 py-2">
                    <Input
                      type="tel"
                      className="h-10"
                      value={r.phone}
                      aria-label={`${t("reservations.phone")} ${i + 1}`}
                      onChange={(e) => patch(r.key, { phone: e.target.value })}
                      onKeyDown={(e) => onEnter(e, r.key)}
                    />
                  </td>
                  <td className="px-2 py-2">
                    <Input
                      className="h-10"
                      value={r.notes}
                      aria-label={`${t("floor.notesOptional")} ${i + 1}`}
                      placeholder={t("floor.notesPlaceholder")}
                      onChange={(e) => patch(r.key, { notes: e.target.value })}
                      onKeyDown={(e) => onEnter(e, r.key)}
                    />
                  </td>
                  <td className="px-1 py-2">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-10 w-10"
                      aria-label={t("reservations.bulkRemoveRow", { n: i + 1 })}
                      onClick={() => removeRow(r.key)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" className="h-11" onClick={addRow}>
          <Plus className="mr-2 h-4 w-4" /> {t("reservations.bulkAddRow")}
        </Button>
        <span className="ml-auto text-sm text-muted-foreground">
          {t("reservations.bulkReady", { count: valid.length })}
        </span>
        <Button
          className="h-11"
          // not disabled when rows are incomplete: the click is what shows the red
          disabled={busy}
          onClick={() => void save()}
        >
          <Wand2 className="mr-2 h-4 w-4" /> {t("reservations.bulkSave")}
        </Button>
      </div>
    </div>
  );
}
