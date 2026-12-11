/**
 * "Ordina veloce": what the waiter typed on the keypad → which table.
 *
 * The full name always wins first, because real names contain "/" ("102/1"
 * is its own table). Only when nothing is called exactly that do we read
 * "32/2" as table "32", subtable "2" (split at the LAST "/").
 */
export function resolveQuickTable(
  input: string,
  tables: { id: string; name: string }[],
): { tableId: string; subtable: string | null } | null {
  const typed = norm(input);
  if (!typed) return null;
  const exact = tables.find((t) => norm(t.name) === typed);
  if (exact) return { tableId: exact.id, subtable: null };
  const cut = typed.lastIndexOf("/");
  if (cut <= 0) return null;
  const base = typed.slice(0, cut).trim();
  const sub = typed.slice(cut + 1).trim();
  if (!base || !sub) return null;
  const baseTable = tables.find((t) => norm(t.name) === base);
  return baseTable ? { tableId: baseTable.id, subtable: sub } : null;
}

/** Up to `limit` tables whose name starts with what was typed */
export function quickTableSuggestions<T extends { name: string }>(
  input: string,
  tables: T[],
  limit = 4,
): T[] {
  const typed = norm(input);
  if (!typed) return [];
  return tables.filter((t) => norm(t.name).startsWith(typed)).slice(0, limit);
}

function norm(s: string): string {
  return s.trim().toLowerCase();
}
