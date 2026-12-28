/** Impostazioni → Asporto: the per-category limits. */

/** How many slot-widths a capacity window may span */
const WINDOW_MULTIPLES = [1, 2, 3, 4];
/** The database refuses a wider window */
const MAX_WINDOW = 240;

/** Pieces typed in the box; null when it is not a usable number */
export function parsePieces(value: string): number | null {
  const v = value.trim();
  return /^[1-9]\d{0,4}$/.test(v) ? Number(v) : null;
}

/** Windows worth offering. A saved one that no longer lines up with the slot
 *  length stays listed, rather than silently changing the rule. */
export function windowChoices(slotMinutes: number, saved: number): number[] {
  const choices = WINDOW_MULTIPLES.map((n) => slotMinutes * n).filter((m) => m <= MAX_WINDOW);
  if (!choices.includes(saved)) choices.push(saved);
  return choices.sort((a, b) => a - b);
}

export function activeCount(limits: { is_active: boolean }[]): number {
  return limits.filter((l) => l.is_active).length;
}
