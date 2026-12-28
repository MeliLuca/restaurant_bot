import { filterByText } from "@/lib/settings/list";

/** Impostazioni → Tavoli ed etichette: filters and tag counts. */

type Tagged = { table_tags: { id: string }[] };

export type TableFilter = {
  query: string;
  tagId: string | null;
  capacity: number | null;
};

export function filterTables<T extends Tagged & { name: string; capacity: number }>(
  tables: T[],
  { query, tagId, capacity }: TableFilter,
): T[] {
  return filterByText(tables, query, (t) => t.name).filter(
    (t) =>
      (tagId === null || t.table_tags.some((g) => g.id === tagId)) &&
      (capacity === null || t.capacity === capacity),
  );
}

export function capacitiesOf(tables: { capacity: number }[]): number[] {
  return Array.from(new Set(tables.map((t) => t.capacity))).sort((a, b) => a - b);
}

/** How many tables carry each tag */
export function tagUsage(tables: Tagged[]): Map<string, number> {
  const usage = new Map<string, number>();
  for (const t of tables)
    for (const g of t.table_tags) usage.set(g.id, (usage.get(g.id) ?? 0) + 1);
  return usage;
}

/** Tags carried by at least one selected table: the ones worth removing */
export function tagsOnSelected(
  tables: (Tagged & { id: string })[],
  selected: ReadonlySet<string>,
): Set<string> {
  return new Set(
    tables.filter((t) => selected.has(t.id)).flatMap((t) => t.table_tags.map((g) => g.id)),
  );
}
