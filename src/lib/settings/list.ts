import { normalize } from "@/lib/menu-search";

/** Search and selection rules shared by the long lists of Impostazioni. */

/** Every word typed must appear, in any order, whatever the accents or case.
 *  Nothing left to look for (spaces, punctuation) shows everything. */
export function filterByText<T>(
  items: T[],
  query: string,
  text: (item: T) => string,
): T[] {
  const words = normalize(query).split(" ").filter(Boolean);
  if (words.length === 0) return items;
  return items.filter((item) => {
    const haystack = normalize(text(item));
    return words.every((w) => haystack.includes(w));
  });
}

export function toggleOne(selected: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(selected);
  if (!next.delete(id)) next.add(id);
  return next;
}

/** Acts on the rows in view only: what a filter hides stays selected */
export function toggleAllShown(
  selected: ReadonlySet<string>,
  shown: string[],
): Set<string> {
  const next = new Set(selected);
  const allOn = shown.every((id) => next.has(id));
  for (const id of shown) {
    if (allOn) next.delete(id);
    else next.add(id);
  }
  return next;
}
