/**
 * Quick picks for a new sottoconto: the first few numbers not already open on
 * the table (the cassa's own placeholder suggests "1, 2, Gino…"). Free-text
 * names stay possible through the input next to them.
 */
export function nextSplitSuggestions(
  open: (string | null)[],
  count = 4,
): string[] {
  const taken = new Set(
    open.filter((s): s is string => s !== null).map((s) => s.trim().toLowerCase()),
  );
  const out: string[] = [];
  for (let n = 1; out.length < count; n++) {
    if (!taken.has(String(n))) out.push(String(n));
  }
  return out;
}
