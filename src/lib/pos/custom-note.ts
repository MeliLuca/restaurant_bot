/**
 * The free-text "nota personalizzata" a waiter types on the phone. It travels
 * in the same `TicketLine.notes` array as the note rapide and ends up in
 * `order_items.notes`, comma-joined — so a comma inside it would split it into
 * two print rows. It is told apart from the note rapide only by NOT being one
 * of them; there is no marker stored.
 *
 * Pure and React-free.
 */

/** Long enough for "taglio per bambino, senza sale", short enough to read
 * on a 42-column comanda in two lines at most. */
export const CUSTOM_NOTE_MAX = 60;

/** One clean row: whitespace collapsed, commas turned into " - ", capped. */
export function sanitizeCustomNote(raw: string): string {
  return raw
    .split(",")
    .map((part) => part.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join(" - ")
    .slice(0, CUSTOM_NOTE_MAX)
    .trim();
}

/** A line's notes → the note rapide it carries + its custom text. */
export function splitLineNotes(
  notes: string[],
  quickNotes: string[],
): { quick: string[]; custom: string } {
  const quick: string[] = [];
  const custom: string[] = [];
  for (const n of notes) (quickNotes.includes(n) ? quick : custom).push(n);
  return { quick, custom: custom.join(" - ") };
}

/** Note rapide first (already ordered), then the custom text if any. */
export function joinLineNotes(quick: string[], custom: string): string[] {
  const clean = sanitizeCustomNote(custom);
  return clean && !quick.includes(clean) ? [...quick, clean] : [...quick];
}
