// Custom dish (client-safe): the price of a dish that is not on the menu,
// from the ingredients written. Pure — the data comes in, no I/O, no model,
// no import from @/lib/ai/* runtime code — so the menu search (device) and
// the AI order pipeline (server) share one logic.
//
// The base dish is chosen among the dishes that allow variations: fewest
// variation lines first (the kitchen reads few lines), then the price that
// moves least from the dish's own price (coherent), then the most expensive.
// Sizes of one dish (same category, same ingredients) count once: the size
// the text names, else the smallest.
// Every amount is a menu or pantry price or the result of lib/money.ts.

import type { Category } from "@/lib/database.types";
import type { VariationData } from "@/lib/api";
import { isCodeNamedCategory, menuLabel, type MenuItemView } from "@/lib/menu-display";
import { addedIngredientsCharges, toCents, unitPriceWithModifiers } from "@/lib/money";
import { variationsToModifiers, type VariationOption } from "@/lib/pos/variation-selection";
import type { SelectedModifier } from "@/stores/ticket-store";
import type { CustomDishProposal, PriceBreakdownRow } from "@/lib/ai/contracts/order";
import { normalize } from "@/lib/menu-search";
import { joinList, resolvePhrases, singularCategory } from "./text";

/** The minimum data, the same on the device and on the server. `items` must
 * already exclude coperto and placeholders. */
export interface DishData {
  categories: Category[];
  items: MenuItemView[];
  variations: VariationData;
  /** every dish's own ingredients, variation-enabled or not. Server only: with
   * it a category without variation dishes still gets a "fuori menù" proposal
   * and ingredients found only on such dishes resolve. */
  itemIngredients?: Record<string, VariationOption[]>;
}

/** Pizze and bruschette list their base among the ingredients (checked in
 * the DB): "pizza con burrata" means pomodoro + mozzarella + burrata. */
const PIZZA_BASE = ["pomodoro", "mozzarella"];

export interface AskedIngredient {
  name: string;
  written: string;
  ingredientId: string | null;
  implied: boolean;
}

/** Every ingredient the house knows, pantry first (it is what can be added) */
export function ingredientPool(data: DishData): VariationOption[] {
  const seen = new Set<string>();
  const pool: VariationOption[] = [];
  const push = (i: VariationOption) => {
    if (seen.has(i.id)) return;
    seen.add(i.id);
    pool.push(i);
  };
  data.variations.pantry.forEach(push);
  Object.values(data.variations.byItem).forEach((list) => list.forEach(push));
  if (data.itemIngredients) {
    Object.values(data.itemIngredients).forEach((list) => list.forEach(push));
  }
  return pool;
}

/**
 * Written phrases → the ingredients asked for, deduplicated. For a code-named
 * category the base is implied (minus whatever `removed` takes off, or the
 * pomodoro of a "bianca"); unknown words come back with ingredientId null.
 */
export function askedIngredients(
  phrases: string[],
  removed: string[],
  category: Category,
  data: DishData,
  opts: { bianca?: boolean } = {},
): AskedIngredient[] {
  const pool = ingredientPool(data);
  const out: AskedIngredient[] = [];
  const has = (id: string) => out.some((a) => a.ingredientId === id);
  const removedIds = new Set(resolvePhrases(removed, pool).found.map((f) => f.ingredient.id));
  if (isCodeNamedCategory(category.name)) {
    PIZZA_BASE.forEach((n) => {
      if (opts.bianca && n === "pomodoro") return;
      const ing = pool.find((i) => normalize(i.name) === n);
      if (ing && !removedIds.has(ing.id)) {
        out.push({ name: ing.name, written: n, ingredientId: ing.id, implied: true });
      }
    });
  }
  const { found, unknown } = resolvePhrases(phrases, pool);
  found.forEach(({ written, ingredient }) => {
    if (removedIds.has(ingredient.id)) return;
    if (has(ingredient.id)) {
      // written although implied: it is part of the name after all
      const a = out.find((x) => x.ingredientId === ingredient.id)!;
      a.implied = false;
      a.written = written;
      return;
    }
    out.push({ name: ingredient.name, written, ingredientId: ingredient.id, implied: false });
  });
  unknown.forEach((w) => out.push({ name: w, written: w, ingredientId: null, implied: false }));
  return out;
}

/** Jaccard of the asked set with a dish; unknown asks only widen the union */
export function overlapWith(asked: AskedIngredient[], dishIds: string[]): number {
  const a = new Set(asked.flatMap((x) => (x.ingredientId ? [x.ingredientId] : [])));
  const unknown = asked.filter((x) => !x.ingredientId).length;
  const d = new Set(dishIds);
  let inter = 0;
  a.forEach((id) => {
    if (d.has(id)) inter += 1;
  });
  const union = a.size + d.size - inter + unknown;
  return union === 0 ? 0 : inter / union;
}

/** The variation that turns `item` into the asked dish, priced by the POS rules */
export function variationFor(
  item: MenuItemView,
  asked: AskedIngredient[],
  data: DishData,
  ownIngredients?: VariationOption[],
): { modifiers: SelectedModifier[]; price: number } {
  const own = ownIngredients ?? data.variations.byItem[item.id] ?? [];
  const askedIds = new Set(asked.flatMap((a) => (a.ingredientId ? [a.ingredientId] : [])));
  const ownIds = new Set(own.map((i) => i.id));
  const removedIds = own.filter((i) => !askedIds.has(i.id)).map((i) => i.id);
  const addedIds = Array.from(askedIds).filter((id) => !ownIds.has(id));
  const modifiers = variationsToModifiers(own, data.variations.pantry, { removedIds, addedIds });
  return { modifiers, price: unitPriceWithModifiers(Number(item.price), modifiers) };
}

const nameWords = (name: string) => normalize(name).split(" ").filter(Boolean);
const sizeKey = (item: MenuItemView, ownIds: string[]) =>
  `${item.category_id}|${Array.from(new Set(ownIds)).sort().join(",")}`;

/** The dishes of one category with the same ingredients: the sizes of one dish
 * (e.g. "Saporita — normale" / "Saporita — maxi"), keyed by sizeKey */
function sizeGroups(data: DishData): MenuItemView[][] {
  const groups = new Map<string, MenuItemView[]>();
  for (const item of data.items) {
    const own = data.variations.byItem[item.id] ?? data.itemIngredients?.[item.id];
    if (!own || own.length === 0) continue;
    const key = sizeKey(item, own.map((i) => i.id));
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return Array.from(groups.values()).filter((g) => g.length > 1);
}

/** Words that tell the sizes of one dish apart ("maxi", "normale"): in some
 * names of a size group, not in all of them */
export function sizeWords(data: DishData): Set<string> {
  const out = new Set<string>();
  for (const group of sizeGroups(data)) {
    const sets = group.map((i) => new Set(nameWords(i.name)));
    sets.forEach((set) =>
      set.forEach((w) => {
        if (!sets.every((s) => s.has(w))) out.add(w);
      }),
    );
  }
  return out;
}

/**
 * Sizes of one dish are one candidate, never a tie the most expensive wins:
 * the size the text names ("maxi"), else the smallest (cheapest). A bigger
 * size the guest did not ask for is not a coherent price.
 */
function keepOneSize(
  cands: Candidate[],
  ownIdsOf: (c: Candidate) => string[],
  size: string[],
): Candidate[] {
  const wanted = new Set(size.map((w) => normalize(w)));
  const groups = new Map<string, Candidate[]>();
  cands.forEach((c) => {
    const key = sizeKey(c.item, ownIdsOf(c));
    groups.set(key, [...(groups.get(key) ?? []), c]);
  });
  const keep = new Set<Candidate>();
  groups.forEach((group) => {
    const named = group.filter((c) => nameWords(c.item.name).some((w) => wanted.has(w)));
    const pool = named.length > 0 ? named : group;
    const pick = pool.reduce((best, c) => {
      const d = Number(c.item.price) - Number(best.item.price);
      return d < 0 || (d === 0 && c.item.id < best.item.id) ? c : best;
    });
    keep.add(pick);
  });
  return cands.filter((c) => keep.has(c));
}

export interface Candidate {
  item: MenuItemView;
  category: Category;
  asked: AskedIngredient[];
  overlap: number;
  modifiers: SelectedModifier[];
  price: number;
  /** variation lines (removals + additions) plus the unsatisfiable asks */
  lines: number;
  /** asked ingredients (known) that are neither in the dish nor in the pantry:
   * no modifier can add them, so they count as a line each for ranking */
  unsatisfiable: number;
  /** |final − base| in cents */
  drift: number;
}

/**
 * Dishes that allow variations (key presence in byItem), of `categoryIds`
 * (all when null), each priced as the variation that makes it the asked dish.
 * Best first: fewest lines, least price drift, most expensive, then id.
 */
export function rankCandidates(
  phrases: string[],
  removed: string[],
  categoryIds: string[] | null,
  data: DishData,
  opts: { bianca?: boolean; size?: string[] } = {},
): Candidate[] {
  const wanted = categoryIds ? new Set(categoryIds) : null;
  const categories = new Map(data.categories.map((c) => [c.id, c]));
  // asked depends on the category only through the implied pizza base
  const askedCache = new Map<string, AskedIngredient[]>();
  const askedFor = (category: Category) => {
    const key = isCodeNamedCategory(category.name) ? "code" : "plain";
    let a = askedCache.get(key);
    if (!a) {
      a = askedIngredients(phrases, removed, category, data, opts);
      askedCache.set(key, a);
    }
    return a;
  };
  const pantryIds = new Set(data.variations.pantry.map((i) => i.id));
  const out: Candidate[] = [];
  for (const item of data.items) {
    if (!(item.id in data.variations.byItem)) continue;
    if (wanted && !wanted.has(item.category_id)) continue;
    const category = categories.get(item.category_id);
    if (!category) continue;
    const asked = askedFor(category);
    const ownIds = data.variations.byItem[item.id].map((i) => i.id);
    const { modifiers, price } = variationFor(item, asked, data);
    const ownSet = new Set(ownIds);
    const unsatisfiable = asked.filter(
      (a) => a.ingredientId && !ownSet.has(a.ingredientId) && !pantryIds.has(a.ingredientId),
    ).length;
    out.push({
      item,
      category,
      asked,
      overlap: overlapWith(asked, ownIds),
      modifiers,
      price,
      lines: modifiers.length + unsatisfiable,
      unsatisfiable,
      drift: Math.abs(toCents(price) - toCents(Number(item.price))),
    });
  }
  const ownIdsOf = (c: Candidate) => data.variations.byItem[c.item.id].map((i) => i.id);
  return keepOneSize(out, ownIdsOf, opts.size ?? []).sort(
    (a, b) =>
      a.lines - b.lines ||
      a.drift - b.drift ||
      b.price - a.price ||
      (a.item.id < b.item.id ? -1 : a.item.id > b.item.id ? 1 : 0),
  );
}

/**
 * Fallback when no dish in scope allows variations: every dish with known
 * ingredients, by overlap, then the more expensive, then id. Priced like a
 * variation of the dish's own ingredients, but always fuori menù.
 */
function fallbackCandidates(
  phrases: string[],
  removed: string[],
  categoryIds: string[] | null,
  data: DishData,
  opts: { bianca?: boolean; size?: string[] },
): Candidate[] {
  const all = data.itemIngredients;
  if (!all) return [];
  const wanted = categoryIds ? new Set(categoryIds) : null;
  const categories = new Map(data.categories.map((c) => [c.id, c]));
  const out: Candidate[] = [];
  for (const item of data.items) {
    const own = all[item.id];
    if (!own || own.length === 0) continue;
    if (wanted && !wanted.has(item.category_id)) continue;
    const category = categories.get(item.category_id);
    if (!category) continue;
    const asked = askedIngredients(phrases, removed, category, data, opts);
    const { modifiers, price } = variationFor(item, asked, data, own);
    out.push({
      item,
      category,
      asked,
      overlap: overlapWith(asked, own.map((i) => i.id)),
      modifiers,
      price,
      lines: modifiers.length,
      unsatisfiable: 0,
      drift: Math.abs(toCents(price) - toCents(Number(item.price))),
    });
  }
  return keepOneSize(out, (c) => all[c.item.id].map((i) => i.id), opts.size ?? []).sort(
    (a, b) =>
      b.overlap - a.overlap ||
      b.price - a.price ||
      (a.item.id < b.item.id ? -1 : a.item.id > b.item.id ? 1 : 0),
  );
}

/** Rows that add up to the price: what each addition is charged after swaps
 * and the taper (addedIngredientsCharges), cent-rounded so they sum exactly */
function breakdownRows(
  baseLabel: string,
  basePrice: number,
  modifiers: SelectedModifier[],
  unknown: string[],
  total: number,
): PriceBreakdownRow[] {
  const rows: PriceBreakdownRow[] = [{ kind: "base", label: baseLabel, amount: basePrice }];
  const charges = addedIngredientsCharges(modifiers);
  const surchargeCents = toCents(total) - toCents(basePrice);
  const additions = modifiers
    .map((m, i) => ({ m, cents: Math.floor(charges[i] + 1e-9) }))
    .filter(({ m }) => !m.isRemoval);
  // the floored shares lose a few cents to rounding: give them back to the first
  const lost = surchargeCents - additions.reduce((s, a) => s + a.cents, 0);
  if (additions.length > 0 && lost > 0) {
    const i = additions.findIndex((a) => a.cents > 0);
    additions[i >= 0 ? i : 0].cents += lost;
  }
  modifiers
    .filter((m) => m.isRemoval)
    .forEach((m) =>
      rows.push({ kind: "removal", label: m.name, amount: 0, credit: m.creditPrice ?? 0 }),
    );
  additions.forEach(({ m, cents }) =>
    rows.push({ kind: "addition", label: m.name, amount: cents / 100 }),
  );
  unknown.forEach((u) => rows.push({ kind: "unknown", label: u, amount: 0 }));
  rows.push({ kind: "total", label: "", amount: total });
  return rows;
}

function labelOf(item: MenuItemView, category: Category) {
  return menuLabel(item, category.name);
}

/**
 * The proposal for a dish written by its ingredients, or null when no asked
 * word is a known ingredient (the implied base does not count) or there is no
 * dish that allows variations to build on.
 */
export function proposeCustomDish(
  input: {
    categoryIds: string[] | null;
    phrases: string[];
    removed?: string[];
    quantity?: number;
    sourceText?: string;
    name?: string;
    bianca?: boolean;
    /** size words from the text ("maxi"): which size of a dish to build on */
    size?: string[];
  },
  data: DishData,
  minOverlap: number,
): CustomDishProposal | null {
  const opts = { bianca: input.bianca, size: input.size };
  const removed = input.removed ?? [];
  let ranked = rankCandidates(input.phrases, removed, input.categoryIds, data, opts);
  const fallback = ranked.length === 0;
  if (fallback) ranked = fallbackCandidates(input.phrases, removed, input.categoryIds, data, opts);
  if (ranked.length === 0) return null;
  const best = ranked[0];
  const asked = best.asked;
  if (!asked.some((a) => a.ingredientId && !a.implied)) return null;

  const category = best.category;
  const label = labelOf(best.item, category);
  const unknown = asked.filter((a) => !a.ingredientId).map((a) => a.name);

  const similar = ranked.slice(0, 3).map((c) => ({
    menuItemId: c.item.id,
    name: labelOf(c.item, c.category).title,
    basePrice: Number(c.item.price),
    price: c.price,
    overlap: round2(c.overlap),
  }));
  const prices = similar.map((s) => s.price);

  const written = asked.filter((a) => !a.implied).map((a) => a.name);
  // "bianca" is read as "no pomodoro", never as a word: the free name says
  // it, or the kitchen would make it rossa
  const dish = `${singularCategory(category.name)}${input.bianca ? " bianca" : ""}`;
  const name = input.name?.trim() || `${dish} con ${joinList(written)}`;

  return {
    kind: "custom",
    sourceText: input.sourceText ?? input.phrases.join(", "),
    quantity: Math.max(1, Math.min(20, Math.round(input.quantity ?? 1))),
    name,
    categoryId: category.id,
    categoryName: category.name,
    ingredients: asked.map((a) => ({
      name: a.name,
      written: a.written,
      ingredientId: a.ingredientId,
      implied: a.implied,
    })),
    mode: !fallback && best.unsatisfiable === 0 && best.overlap >= minOverlap ? "variation" : "custom",
    base: {
      menuItemId: best.item.id,
      name: label.title,
      caption: label.ingredients,
      price: Number(best.item.price),
      allowsVariations: !fallback,
    },
    overlap: round2(best.overlap),
    modifiers: best.modifiers,
    price: best.price,
    breakdown: breakdownRows(label.title, Number(best.item.price), best.modifiers, unknown, best.price),
    similar,
    range: { min: Math.min(...prices), max: Math.max(...prices) },
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
