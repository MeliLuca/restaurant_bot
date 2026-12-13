/**
 * "Lista prenotazioni": many bookings typed as rows, checked before saving.
 * Pure, so the rules are tested apart from the screen.
 */

export interface BulkRow {
  key: string;
  name: string;
  party: string;
  time: string;
  phone: string;
  tagIds: string[];
  notes: string;
}

export type BulkField = "name" | "party" | "time";

export interface ParsedRow {
  key: string;
  customerName: string;
  partySize: number;
  reservedAt: Date;
  phone: string;
  tagIds: string[];
  notes: string;
}

let seq = 0;

/** A blank row; `time` lets a new row start at the time of the one above */
export function emptyRow(time = ""): BulkRow {
  seq += 1;
  return {
    key: `row-${Date.now().toString(36)}-${seq}`,
    name: "",
    party: "",
    time,
    phone: "",
    tagIds: [],
    notes: "",
  };
}

/**
 * Nothing typed in it. The time alone doesn't count (new rows inherit it);
 * a phone, a note or a chip does, so such a row is flagged rather than dropped.
 */
export function isEmptyRow(r: BulkRow): boolean {
  return (
    !r.name.trim() &&
    !r.party.trim() &&
    !r.phone.trim() &&
    !r.notes.trim() &&
    r.tagIds.length === 0
  );
}

/** "8:30" → "08:30"; anything that isn't a time of day → null */
export function normaliseTime(s: string): string | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, "0")}:${m[2]}`;
}

/** Splits rows into savable bookings and, per row key, the fields to fix */
export function parseBulkRows(
  rows: BulkRow[],
  day: string,
): { valid: ParsedRow[]; errors: Map<string, BulkField[]> } {
  const [y, mo, d] = day.split("-").map(Number);
  const valid: ParsedRow[] = [];
  const errors = new Map<string, BulkField[]>();

  rows.forEach((r) => {
    if (isEmptyRow(r)) return;
    const bad: BulkField[] = [];
    const name = r.name.trim();
    if (!name) bad.push("name");
    const party = r.party.trim();
    const size = /^\d+$/.test(party) ? Number(party) : NaN;
    if (!(size >= 1)) bad.push("party");
    const time = normaliseTime(r.time);
    if (!time) bad.push("time");
    if (bad.length > 0) {
      errors.set(r.key, bad);
      return;
    }
    const [h, min] = time!.split(":").map(Number);
    valid.push({
      key: r.key,
      customerName: name,
      partySize: size,
      reservedAt: new Date(y, mo - 1, d, h, min, 0, 0),
      phone: r.phone.trim(),
      tagIds: r.tagIds,
      notes: r.notes.trim(),
    });
  });

  return { valid, errors };
}
