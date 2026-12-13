/**
 * How full each day of a month is, for the calendar on Prenotazioni:
 * covers of the bookings already on a table ÷ seats of the bookable rooms.
 * Pure, so the rules are tested apart from the screen.
 */
import type { ReservationStatus } from "@/lib/database.types";

/** 0 = under 25%, 1 = from 25%, 2 = from 50%, 3 = from 75%, 4 = from 90% */
export type LoadLevel = 0 | 1 | 2 | 3 | 4;

export const LOAD_THRESHOLDS = [25, 50, 75, 90] as const;

export interface DayLoad {
  covers: number;
  /** rounded percentage of the bookable seats (may pass 100) */
  pct: number;
  level: LoadLevel;
}

export function loadLevel(pct: number): LoadLevel {
  let level = 0;
  LOAD_THRESHOLDS.forEach((t, i) => {
    if (pct >= t) level = i + 1;
  });
  return level as LoadLevel;
}

/** Seats of every table except those in a room closed to bookings */
export function bookableSeats(
  tables: { capacity: number; map_id: string | null }[],
  maps: { id: string; bookable: boolean }[],
): number {
  const closed = new Set(maps.filter((m) => !m.bookable).map((m) => m.id));
  return tables.reduce(
    (sum, t) => (t.map_id !== null && closed.has(t.map_id) ? sum : sum + t.capacity),
    0,
  );
}

function localDayKey(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * Per local day ("YYYY-MM-DD"): only bookings with tables count (booked or
 * already seated); cancelled and no-show never do. Lunch and dinner together.
 */
export function monthLoad(
  reservations: {
    reserved_at: string;
    party_size: number;
    status: ReservationStatus;
    table_ids: string[];
  }[],
  seats: number,
): Map<string, DayLoad> {
  const covers = new Map<string, number>();
  reservations.forEach((r) => {
    if (r.status !== "booked" && r.status !== "seated") return;
    if (r.table_ids.length === 0) return;
    const key = localDayKey(r.reserved_at);
    covers.set(key, (covers.get(key) ?? 0) + r.party_size);
  });
  const out = new Map<string, DayLoad>();
  covers.forEach((c, key) => {
    const raw = seats > 0 ? (c / seats) * 100 : 0;
    out.set(key, { covers: c, pct: Math.round(raw), level: loadLevel(raw) });
  });
  return out;
}
