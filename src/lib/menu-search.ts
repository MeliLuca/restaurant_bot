import type { Category } from "@/lib/database.types";
import { menuLabel, type MenuItemView } from "@/lib/menu-display";

/**
 * One search engine for every screen that looks things up in the listino: the
 * till, the phone, and the settings menu manager.
 *
 * What a waiter types is not what the listino says. They type without accents,
 * in whatever word order comes out, they name an ingredient rather than a dish,
 * and they say "piadina" when the category is called "Piadine". Each of those
 * is handled below; between them they are most of what "search doesn't work"
 * meant before this existed.
 */

/**
 * Accent-insensitive lowercase, with punctuation flattened to spaces so
 * "Hoegaarden Blanche — cl 0,25" tokenises the same way it is spoken.
 */
export function normalize(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Below this length a word is left alone — short queries stay literal. */
const STEM_MIN_LENGTH = 4;

/**
 * Crude Italian plural fold, NOT a general stemmer: drop a trailing a/e/i/o.
 *
 * Menu vocabulary pluralises by swapping that final vowel — piadina/piadine,
 * bruschetta/bruschette, pizza/pizze, panino/panini, birra/birre — so plain
 * substring matching misses the singular a waiter actually types
 * ("piadine".includes("piadina") is false). Folding both the query and the
 * indexed text through the same rule makes the two meet in the middle at
 * "piadin". Words ending in a consonant are untouched, so "hamburger" and
 * "toast" match themselves and nothing else.
 *
 * The 4-character floor guarantees at least 3 characters survive, which is what
 * keeps the fold from collapsing distinct short words together.
 */
export function stem(word: string): string {
  if (word.length < STEM_MIN_LENGTH) return word;
  return /[aeio]$/.test(word) ? word.slice(0, -1) : word;
}

// Spellings of the same word, folded to one on both sides of a match: the
// listino says "TEE PESCA", a waiter types tè / the / thè / tea (2026-12-16).
const WORD_ALIASES: Record<string, string> = { te: "tee", the: "tee", tea: "tee" };

/** Normalised, stemmed words — the unit both sides of a match are built from. */
export function tokenize(s: string): string[] {
  const normalized = normalize(s);
  return normalized ? normalized.split(" ").map((w) => stem(WORD_ALIASES[w] ?? w)) : [];
}

/**
 * The searchable text of an item, as one string. Callers pass whatever fields
 * identify their rows; matching is substring-based, so a single joined haystack
 * beats a per-field scan.
 */
export function buildHaystack(parts: (string | null | undefined)[]): string {
  return tokenize(parts.filter(Boolean).join(" ")).join(" ");
}

export interface MenuSearchEntry {
  item: MenuItemView;
  haystack: string;
  /** The dish name alone, tokenised: where an exact or close hit is judged */
  nameTokens: string[];
  /** The category name, tokenised: "pizza" in "pizza salsiccia" names the
   * section, not the dish */
  categoryTokens: string[];
  /** What the row shows (a pizza's codice, else its name): the A→Z key */
  title: string;
  /** The category's place in the listino: equal ranks keep its order */
  categoryOrder: number;
}

export type MenuSearchIndex = MenuSearchEntry[];

/**
 * Pre-normalised text per item, so a keystroke only scans strings.
 *
 * The haystack spans codice, name, ingredients AND the category name, which is
 * what lets one box answer all the ways a dish gets asked for: "1202", "toast
 * prosciutto", "prosciutto" (every category, not just the pizzas whose name
 * column happens to be a topping list), and "piadina" (the whole section).
 */
export function buildMenuIndex(
  items: MenuItemView[],
  categories: Category[],
): MenuSearchIndex {
  const categoryName = new Map(categories.map((c) => [c.id, c.name]));
  const categoryOrder = new Map(categories.map((c, i) => [c.id, i]));
  return items.map((item) => {
    const category = categoryName.get(item.category_id);
    return {
      item,
      haystack: buildHaystack([
        item.codice,
        item.name,
        ...(item.ingredients ?? []),
        category,
      ]),
      nameTokens: tokenize(item.name),
      categoryTokens: tokenize(category ?? ""),
      title: menuLabel(item, category).title,
      categoryOrder: categoryOrder.get(item.category_id) ?? categories.length,
    };
  });
}

/** How well a hit answers the query, best first (user request 2026-12-11):
 * "pollo fritto" puts the dish called Pollo Fritto on top, then the dishes
 * whose name holds the words, then the ones found only through an
 * ingredient or the category. */
export const SearchRank = {
  /** the name is the query (any word order), or the codice is */
  Exact: 0,
  /** every word is a whole word of the name ("zucca" in "…, zucca, speck") */
  NameWords: 1,
  /** every word starts a word of the name ("zucca" → "zucchine") */
  Name: 2,
  /** matched through ingredients, category or a partial codice */
  Other: 3,
} as const;
export type SearchRank = (typeof SearchRank)[keyof typeof SearchRank];

// the pizza base is in the name ("Base, salsiccia, friarielli") but never
// typed: "salsiccia friarielli" is that pizza exactly
const IMPLIED_NAME_WORDS = new Set(["base"].map(stem));

export function searchRank(entry: MenuSearchEntry, words: string[]): SearchRank {
  const codice = normalize(entry.item.codice ?? "");
  if (codice && words.length === 1 && words[0] === codice) return SearchRank.Exact;
  // a word that only names the section ("pizza") says nothing about the dish
  // ranking compares word starts: "pollo" is in the name of "Pollo fritto",
  // not of "Anelli di cipolla" (the filter above stays a loose substring)
  const inName = (w: string) => entry.nameTokens.some((n) => n.startsWith(w));
  const asked = words.filter(
    (w) => !entry.categoryTokens.some((c) => c.startsWith(w)) || inName(w),
  );
  if (asked.length === 0) return SearchRank.Other;
  const name = entry.nameTokens.filter((n) => !IMPLIED_NAME_WORDS.has(n));
  const askedSet = new Set(asked.filter((w) => !IMPLIED_NAME_WORDS.has(w)));
  const nameSet = new Set(name);
  if (askedSet.size > 0 && askedSet.size === nameSet.size && Array.from(askedSet).every((w) => nameSet.has(w))) {
    return SearchRank.Exact;
  }
  if (asked.every((w) => nameSet.has(w) || IMPLIED_NAME_WORDS.has(w))) return SearchRank.NameWords;
  return asked.every(inName) ? SearchRank.Name : SearchRank.Other;
}

// On the listino "prosciutto" on a pizza IS the cotto (the crudo is always
// named): "prosciutto cotto" must still find "Base, prosciutto, funghi,
// carciofi" (user request 2026-12-11). The word stays for ranking, so the
// pizza is a near match, not an exact one.
const OPTIONAL_AFTER: Record<string, string[]> = {
  [stem("prosciutto")]: [stem("cotto")],
};

/** The words a hit must contain: all typed, minus a qualifier the listino
 * leaves implicit ("cotto" after "prosciutto") */
function requiredWords(words: string[]): string[] {
  return words.filter((w, i) => !(i > 0 && OPTIONAL_AFTER[words[i - 1]]?.includes(w)));
}

// …but a dish with only the crudo is not what "prosciutto cotto" asked for
const COTTO = stem("cotto");
const CRUDO = stem("crudo");

function matchesAll(e: MenuSearchEntry, words: string[], required: string[]): boolean {
  if (!required.every((w) => e.haystack.includes(w))) return false;
  const relaxed = required.length < words.length;
  if (relaxed && words.includes(COTTO) && !e.haystack.includes(COTTO) && e.haystack.includes(CRUDO)) {
    return false;
  }
  return true;
}

const titleCollator = new Intl.Collator("it", { sensitivity: "base", numeric: true });

/**
 * Every item matching all the typed words, in any order. An empty query means
 * "the whole menu" — browsing and searching are the same list, only narrower.
 *
 * With no query the input order is preserved (the API sorts by sort_order).
 * With one, hits come best first (searchRank); inside a rank, listino
 * category order then A→Z by row title — the list keeps that order,
 * sections included.
 */
export function searchMenu(
  index: MenuSearchIndex,
  query: string,
): MenuItemView[] {
  const words = tokenize(query);
  if (words.length === 0) return index.map((e) => e.item);
  const required = requiredWords(words);
  return index
    .filter((e) => matchesAll(e, words, required))
    .map((e) => ({ e, rank: searchRank(e, words) }))
    .sort(
      (a, b) =>
        a.rank - b.rank ||
        a.e.categoryOrder - b.e.categoryOrder ||
        titleCollator.compare(a.e.title, b.e.title),
    )
    .map(({ e }) => e.item);
}

/** The items whose name IS the query (searchRank Exact): a pizza with
 * exactly the typed toppings, a dish named as typed, an exact codice. */
export function exactHits(index: MenuSearchIndex, query: string): MenuItemView[] {
  const words = tokenize(query);
  if (words.length === 0) return [];
  const required = requiredWords(words);
  return index
    .filter((e) => matchesAll(e, words, required) && searchRank(e, words) === SearchRank.Exact)
    .map((e) => e.item);
}

export interface MenuSection {
  category: Category;
  items: MenuItemView[];
}

/**
 * Items bucketed into categories in menu order, empty categories dropped. The
 * shape the list renders: one sticky-headed section per category, whether it is
 * showing the whole menu or three search hits.
 */
export function groupByCategory(
  items: MenuItemView[],
  categories: Category[],
  /** search results: sections follow the items' own (ranked) order, so the
   * best hit's section comes first, whatever the listino says */
  itemOrder = false,
): MenuSection[] {
  const byCategory = new Map<string, MenuItemView[]>();
  for (const item of items) {
    const bucket = byCategory.get(item.category_id);
    if (bucket) bucket.push(item);
    else byCategory.set(item.category_id, [item]);
  }
  const sections = categories
    .map((category) => ({
      category,
      items: byCategory.get(category.id) ?? [],
    }))
    .filter((section) => section.items.length > 0);
  if (!itemOrder) return sections;
  const first = new Map<string, number>();
  items.forEach((item, i) => {
    if (!first.has(item.category_id)) first.set(item.category_id, i);
  });
  // Array.sort is stable: equal positions keep the listino's order
  return sections.sort(
    (a, b) => (first.get(a.category.id) ?? 0) - (first.get(b.category.id) ?? 0),
  );
}
