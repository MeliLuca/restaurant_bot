"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useRealtimeRefresh } from "@/hooks/use-realtime-refresh";
import { fetchReservationsBetween } from "@/lib/api";
import type { FloorMap, Reservation, RestaurantTable } from "@/lib/database.types";
import { useLangStore } from "@/lib/i18n/store";
import { useT } from "@/lib/i18n/use-translation";
import {
  bookableSeats,
  LOAD_THRESHOLDS,
  monthLoad,
  type LoadLevel,
} from "@/lib/reservations/month-load";
import { cn } from "@/lib/utils";

const OPEN_KEY = "rms.reservations.calendarOpen";

/** Background per load level: none, then green → yellow → orange → red */
const LEVEL_CLASS: Record<LoadLevel, string> = {
  0: "",
  1: "bg-emerald-200 text-emerald-950 dark:bg-emerald-800 dark:text-emerald-50",
  2: "bg-yellow-200 text-yellow-950 dark:bg-yellow-700 dark:text-yellow-50",
  3: "bg-orange-300 text-orange-950 dark:bg-orange-700 dark:text-orange-50",
  4: "bg-red-400 text-red-950 dark:bg-red-700 dark:text-red-50",
};

const pad = (n: number) => String(n).padStart(2, "0");
const keyOf = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;

interface MonthCalendarProps {
  /** "YYYY-MM-DD" shown on the page; the calendar opens on its month */
  day: string;
  onDayChange: (day: string) => void;
  tables: RestaurantTable[];
  maps: FloorMap[];
}

/**
 * Small month view on Prenotazioni: covers already on a table per day,
 * coloured from 25% / 50% / 75% / 90% of the bookable seats. Click = that day.
 */
export function MonthCalendar({ day, onDayChange, tables, maps }: MonthCalendarProps) {
  const t = useT();
  const lang = useLangStore((s) => s.lang);
  const locale = lang === "it" ? "it-IT" : "en-GB";
  const [open, setOpen] = useState(true);
  const [month, setMonth] = useState(() => {
    const [y, m] = day.split("-").map(Number);
    return { y, m: m - 1 };
  });
  const [reservations, setReservations] = useState<Reservation[]>([]);

  useEffect(() => {
    setOpen(window.localStorage.getItem(OPEN_KEY) !== "0");
  }, []);
  function toggle() {
    setOpen((o) => {
      window.localStorage.setItem(OPEN_KEY, o ? "0" : "1");
      return !o;
    });
  }

  // follow the page when it moves to another month
  useEffect(() => {
    const [y, m] = day.split("-").map(Number);
    setMonth((cur) => (cur.y === y && cur.m === m - 1 ? cur : { y, m: m - 1 }));
  }, [day]);

  const refresh = useCallback(async () => {
    try {
      setReservations(
        await fetchReservationsBetween(
          new Date(month.y, month.m, 1),
          new Date(month.y, month.m + 1, 1),
        ),
      );
    } catch {
      // the calendar is a hint: keep the last counts rather than an error
    }
  }, [month]);
  useEffect(() => {
    if (open) void refresh();
  }, [open, refresh]);
  useRealtimeRefresh("reservations-month", ["reservations", "reservation_tables"], refresh, open);

  const seats = useMemo(() => bookableSeats(tables, maps), [tables, maps]);
  const load = useMemo(() => monthLoad(reservations, seats), [reservations, seats]);

  const first = new Date(month.y, month.m, 1);
  const daysInMonth = new Date(month.y, month.m + 1, 0).getDate();
  const lead = (first.getDay() + 6) % 7; // Monday first
  const todayKey = (() => {
    const d = new Date();
    return keyOf(d.getFullYear(), d.getMonth(), d.getDate());
  })();
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    new Date(2024, 0, 1 + i).toLocaleDateString(locale, { weekday: "narrow" }),
  );
  const title = first.toLocaleDateString(locale, { month: "long", year: "numeric" });
  const shift = (n: number) =>
    setMonth(({ y, m }) => {
      const d = new Date(y, m + n, 1);
      return { y: d.getFullYear(), m: d.getMonth() };
    });

  return (
    <section className="mb-3 rounded-xl border p-2">
      <div className="flex items-center gap-1">
        <button
          type="button"
          className="flex h-9 flex-1 items-center gap-2 rounded-md px-1 text-left text-sm font-medium"
          aria-expanded={open}
          onClick={toggle}
        >
          <CalendarDays className="h-4 w-4 text-muted-foreground" />
          {t("reservations.calTitle")}
          <ChevronDown className={cn("h-4 w-4 transition-transform", !open && "-rotate-90")} />
        </button>
        {open && (
          <>
            <Button
              variant="ghost"
              size="icon"
              className="h-9 w-9"
              aria-label={t("reservations.calPrevMonth")}
              onClick={() => shift(-1)}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="w-32 text-center text-sm capitalize">{title}</span>
            <Button
              variant="ghost"
              size="icon"
              className="h-9 w-9"
              aria-label={t("reservations.calNextMonth")}
              onClick={() => shift(1)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </>
        )}
      </div>

      {open && (
        <>
          <div className="mt-1 grid grid-cols-7 gap-1 text-center text-[11px] text-muted-foreground">
            {weekdays.map((w, i) => (
              <span key={i}>{w}</span>
            ))}
          </div>
          <div className="mt-1 grid grid-cols-7 gap-1">
            {Array.from({ length: lead }, (_, i) => (
              <span key={`e${i}`} />
            ))}
            {Array.from({ length: daysInMonth }, (_, i) => {
              const d = i + 1;
              const key = keyOf(month.y, month.m, d);
              const l = load.get(key);
              const date = new Date(month.y, month.m, d).toLocaleDateString(locale, {
                weekday: "long",
                day: "numeric",
                month: "long",
              });
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => onDayChange(key)}
                  aria-current={key === day ? "date" : undefined}
                  aria-label={t("reservations.calDayAria", {
                    date,
                    covers: l?.covers ?? 0,
                    pct: l?.pct ?? 0,
                  })}
                  title={l ? `${l.covers} · ${l.pct}%` : undefined}
                  className={cn(
                    "flex h-10 flex-col items-center justify-center rounded-md text-xs leading-tight tabular-nums transition-colors hover:ring-1 hover:ring-primary",
                    l ? LEVEL_CLASS[l.level] : "text-muted-foreground",
                    key === day && "ring-2 ring-primary",
                    key === todayKey && "font-bold underline",
                  )}
                >
                  <span>{d}</span>
                  {l && <span className="text-[10px] opacity-80">{l.covers}</span>}
                </button>
              );
            })}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
            {LOAD_THRESHOLDS.map((pct, i) => (
              <span key={pct} className="flex items-center gap-1">
                <span className={cn("h-3 w-3 rounded-sm", LEVEL_CLASS[(i + 1) as LoadLevel])} />
                {t("reservations.calFrom", { pct })}
              </span>
            ))}
            <span className="ml-auto">{t("reservations.calSeats", { seats })}</span>
          </div>
        </>
      )}
    </section>
  );
}
