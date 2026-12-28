/**
 * The draft after the stored settings were read again. Only the fields whose
 * stored value really changed are replaced: re-reading the same values (another
 * window tab, a switch that saves at once) must not wipe what is being typed.
 */
export function rebaseDraft<T extends Record<string, unknown>>(
  draft: T,
  before: T,
  after: T,
): T {
  const next = { ...draft };
  for (const key of Object.keys(after) as (keyof T)[]) {
    if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) next[key] = after[key];
  }
  return next;
}
