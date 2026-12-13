/**
 * Order of the reservation list (Prenotazioni, Sala → Accoglienza, phone):
 * by time, name or party size, either way. Ties always fall back to time,
 * then name, both ascending, so equal rows keep a predictable order.
 */

export type SortKey = "time" | "name" | "people";
export type SortDir = "asc" | "desc";
export interface ReservationSort {
  key: SortKey;
  dir: SortDir;
}

export const DEFAULT_SORT: ReservationSort = { key: "time", dir: "asc" };
export const SORT_KEYS: SortKey[] = ["time", "name", "people"];

interface Sortable {
  customer_name: string;
  party_size: number;
  reserved_at: string;
}

// case and accents don't matter: "èrica" sorts with the e's
const collator = new Intl.Collator("it", { sensitivity: "base", numeric: true });

export function sortReservations<T extends Sortable>(rows: T[], sort: ReservationSort): T[] {
  const sign = sort.dir === "asc" ? 1 : -1;
  const byTime = (a: T, b: T) => Date.parse(a.reserved_at) - Date.parse(b.reserved_at);
  const byName = (a: T, b: T) => collator.compare(a.customer_name, b.customer_name);
  const primary =
    sort.key === "time"
      ? byTime
      : sort.key === "name"
        ? byName
        : (a: T, b: T) => a.party_size - b.party_size;
  return [...rows].sort(
    (a, b) => sign * primary(a, b) || byTime(a, b) || byName(a, b),
  );
}

/** Tapping a key: the same one flips the direction, another starts ascending */
export function nextSort(cur: ReservationSort, key: SortKey): ReservationSort {
  if (cur.key === key) return { key, dir: cur.dir === "asc" ? "desc" : "asc" };
  return { key, dir: "asc" };
}

/** Stored as "key:dir"; anything else → time ascending */
export function parseSort(stored: string | null): ReservationSort {
  const [key, dir] = (stored ?? "").split(":");
  if ((SORT_KEYS as string[]).includes(key) && (dir === "asc" || dir === "desc")) {
    return { key: key as SortKey, dir };
  }
  return DEFAULT_SORT;
}
