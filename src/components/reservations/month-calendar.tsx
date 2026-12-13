"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useRealtimeRefresh } from "@/hooks/use-realtime-refresh";
import { fetchReservationsBetween } from "@/lib/api";
import type {
  FloorMap,
  Reservation,
  RestaurantTable,
} from "@/lib/database.types";
import { useLangStore } from "@/lib/i18n/store";
import { useT } from "@/lib/i18n/use-translation";
import {
  bookableSeats,
  LOAD_THRESHOLDS,
  monthLoad,
  type DayLoad,
  type LoadLevel,
} from "@/lib/reservations/month-load";
import { cn } from "@/lib/utils";

/** Background per load level: none, then green → yellow → orange → red */
const LEVEL_CLASS: Record<LoadLevel, string> = {
  0: "",
  1: "bg-emerald-200 text-emerald-950 dark:bg-emerald-800 dark:text-emerald-50",
  2: "bg-yellow-200 text-yellow-950 dark:bg-yellow-700 dark:text-yellow-50",
  3: "bg-orange-300 text-orange-950 dark:bg-orange-700 dark:text-orange-50",
  4: "bg-red-400 text-red-950 dark:bg-red-700 dark:text-red-50",
};

const pad = (n: number) => String(n).padStart(2, "0");
const keyOfDate = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dateOf = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const addDays = (d: Date, n: number) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
/** Monday of the week holding `d` */
const weekStart = (d: Date) => addDays(d, -((d.getDay() + 6) % 7));

interface DayCalendarProps {
  /** "YYYY-MM-DD" shown on the page */
  day: string;
  onDayChange: (day: string) => void;
  tables: RestaurantTable[];
  maps: FloorMap[];
}

/**
 * The page's day picker (Prenotazioni): the week of the chosen day in one
 * row, each day coloured by its covers already on a table — from 25% / 50%
 * / 75% / 90% of the bookable seats. The day's name opens the whole month.
 */
export function DayCalendar({
  day,
  onDayChange,
  tables,
  maps,
}: DayCalendarProps) {
  const t = useT();
  const lang = useLangStore((s) => s.lang);
  const locale = lang === "it" ? "it-IT" : "en-GB";
  const [open, setOpen] = useState(false);
  const chosen = dateOf(day);
  const [month, setMonth] = useState(() => ({
    y: chosen.getFullYear(),
    m: chosen.getMonth(),
  }));
  const [reservations, setReservations] = useState<Reservation[]>([]);

  // the month shown follows the page's day
  useEffect(() => {
    const d = dateOf(day);
    setMonth((cur) =>
      cur.y === d.getFullYear() && cur.m === d.getMonth()
        ? cur
        : { y: d.getFullYear(), m: d.getMonth() },
    );
  }, [day]);

  const week = weekStart(chosen);
  const weekKey = keyOfDate(week);
  // one read covers the week strip and the month open (they may differ)
  const refresh = useCallback(async () => {
    const w = dateOf(weekKey);
    const monthStart = new Date(month.y, month.m, 1);
    const monthEnd = new Date(month.y, month.m + 1, 1);
    const wEnd = addDays(w, 7);
    try {
      setReservations(
        await fetchReservationsBetween(
          w < monthStart ? w : monthStart,
          wEnd > monthEnd ? wEnd : monthEnd,
        ),
      );
    } catch {
      // the colours are a hint: keep the last ones rather than an error
    }
  }, [month, weekKey]);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  useRealtimeRefresh(
    "reservations-month",
    ["reservations", "reservation_tables"],
    refresh,
  );

  const seats = useMemo(() => bookableSeats(tables, maps), [tables, maps]);
  const load = useMemo(
    () => monthLoad(reservations, seats),
    [reservations, seats],
  );
  const todayKey = keyOfDate(new Date());

  function pick(key: string) {
    onDayChange(key);
    setOpen(false);
  }

  const dayTitle = chosen.toLocaleDateString(locale, {
    weekday: "short",
    day: "numeric",
    month: "long",
  });

  const dayButton = (d: Date, size: "week" | "month") => {
    const key = keyOfDate(d);
    const l: DayLoad | undefined = load.get(key);
    const label = d.toLocaleDateString(locale, {
      weekday: "long",
      day: "numeric",
      month: "long",
    });
    return (
      <button
        key={key}
        type="button"
        onClick={() => pick(key)}
        aria-current={key === day ? "date" : undefined}
        aria-label={t("reservations.calDayAria", {
          date: label,
          covers: l?.covers ?? 0,
          pct: l?.pct ?? 0,
        })}
        title={l ? `${l.covers} · ${l.pct}%` : undefined}
        className={cn(
          "flex flex-col items-center justify-center rounded-md text-xs leading-tight tabular-nums transition-colors hover:ring-1 hover:ring-primary",
          size === "week" ? "h-11" : "h-9",
          l ? LEVEL_CLASS[l.level] : "text-muted-foreground",
          key === day && "ring-2 ring-primary",
          key === todayKey && "font-bold underline",
        )}
      >
        {size === "week" && (
          <span className="text-[10px] uppercase opacity-70">
            {d.toLocaleDateString(locale, { weekday: "narrow" })}
          </span>
        )}
        <span>{d.getDate()}</span>
        {size === "month" && l && (
          <span className="text-[9px] opacity-80">{l.covers}</span>
        )}
      </button>
    );
  };

  const first = new Date(month.y, month.m, 1);
  const daysInMonth = new Date(month.y, month.m + 1, 0).getDate();
  const lead = (first.getDay() + 6) % 7; // Monday first
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    new Date(2024, 0, 1 + i).toLocaleDateString(locale, { weekday: "narrow" }),
  );
  const shiftMonth = (n: number) =>
    setMonth(({ y, m }) => {
      const d = new Date(y, m + n, 1);
      return { y: d.getFullYear(), m: d.getMonth() };
    });

  return (
    <section
      className="mb-2 rounded-xl border p-1.5"
      aria-label={t("reservations.calTitle")}
    >
      <div className="flex items-center gap-1">
        <Button
          variant="ghost"
          size="icon"
          className="h-9 w-9"
          aria-label={t("reservations.calPrevDay")}
          onClick={() => onDayChange(keyOfDate(addDays(chosen, -1)))}
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="flex h-9 flex-1 items-center justify-center gap-1 rounded-md text-sm font-medium capitalize hover:bg-accent"
        >
          {dayTitle}
          <ChevronDown
            className={cn("h-4 w-4 transition-transform", open && "rotate-180")}
          />
        </button>
        {day !== todayKey && (
          <Button
            variant="ghost"
            size="sm"
            className="h-9 px-2"
            onClick={() => pick(todayKey)}
          >
            {t("reservations.today")}
          </Button>
        )}
        <Button
          variant="ghost"
          size="icon"
          className="h-9 w-9"
          aria-label={t("reservations.calNextDay")}
          onClick={() => onDayChange(keyOfDate(addDays(chosen, 1)))}
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>

      {open ? (
        <div className="mt-1">
          <div className="flex items-center justify-between px-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              aria-label={t("reservations.calPrevMonth")}
              onClick={() => shiftMonth(-1)}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="text-sm capitalize">
              {first.toLocaleDateString(locale, {
                month: "long",
                year: "numeric",
              })}
            </span>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              aria-label={t("reservations.calNextMonth")}
              onClick={() => shiftMonth(1)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
          <div className="mt-1 grid grid-cols-7 gap-1 text-center text-[11px] text-muted-foreground">
            {weekdays.map((w, i) => (
              <span key={i}>{w}</span>
            ))}
          </div>
          <div className="mt-1 grid grid-cols-7 gap-1">
            {Array.from({ length: lead }, (_, i) => (
              <span key={`e${i}`} />
            ))}
            {Array.from({ length: daysInMonth }, (_, i) =>
              dayButton(new Date(month.y, month.m, i + 1), "month"),
            )}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-[11px] text-muted-foreground">
            {LOAD_THRESHOLDS.map((pct, i) => (
              <span key={pct} className="flex items-center gap-1">
                <span
                  className={cn(
                    "h-3 w-3 rounded-sm",
                    LEVEL_CLASS[(i + 1) as LoadLevel],
                  )}
                />
                {t("reservations.calFrom", { pct })}
              </span>
            ))}
            <span className="ml-auto">
              {t("reservations.calSeats", { seats })}
            </span>
          </div>
        </div>
      ) : (
        <div className="mt-1 grid grid-cols-7 gap-1">
          {Array.from({ length: 7 }, (_, i) =>
            dayButton(addDays(week, i), "week"),
          )}
        </div>
      )}
    </section>
  );
}
