import {
  addedIngredientsLinearSum,
  addedIngredientsNetSum,
  addedIngredientsSurcharge,
  toCents,
} from "@/lib/money";
import { abundant, isAbundant } from "@/lib/pos/portions";
import type { SelectedModifier } from "@/stores/ticket-store";

/**
 * Variation picking rules, extracted from the desktop dialog so the phone can
 * reuse them instead of re-deriving the pricing — that class of bug is silent
 * (a wrong charge on a valid-looking ticket) and therefore expensive.
 *
 * Replaces the old modifier-group machinery: there are no groups, no min/max
 * rules and nothing to configure per dish. A dish offers its own ingredients
 * to REMOVE and the whole pantry to ADD.
 *
 * Pure and React-free.
 */

/** An ingredient as the picker sees it: the dish's own, or one from the pantry. */
export interface VariationOption {
  id: string;
  name: string;
  /** Price as an addition. Ignored when the option is being removed. */
  price: number;
}

/** What the picker is holding: ingredient ids, never the same one on both
 * sides. An id twice in `addedIds` is a double portion ("abbondante"). */
export interface VariationState {
  removedIds: string[];
  addedIds: string[];
}

export const EMPTY_VARIATIONS: VariationState = { removedIds: [], addedIds: [] };

/** Map a line's existing modifiers back into the two lists. */
export function seedVariations(initial: SelectedModifier[]): VariationState {
  const removedIds: string[] = [];
  const addedIds: string[] = [];
  for (const m of initial) {
    if (!m.ingredientId) continue;
    (m.isRemoval ? removedIds : addedIds).push(m.ingredientId);
  }
  return { removedIds, addedIds };
}

function toggle(ids: string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
}

export function toggleRemoval(
  state: VariationState,
  ingredientId: string,
): VariationState {
  return {
    removedIds: toggle(state.removedIds, ingredientId),
    // taken off the dish: an extra portion of it goes too
    addedIds: state.addedIds.filter((id) => id !== ingredientId),
  };
}

/** On or off altogether, however many portions there were */
export function toggleAddition(
  state: VariationState,
  ingredientId: string,
): VariationState {
  return { ...state, addedIds: toggle(state.addedIds, ingredientId) };
}

/** One more portion: what picking a search suggestion does */
export function addPortion(
  state: VariationState,
  ingredientId: string,
): VariationState {
  return { ...state, addedIds: [...state.addedIds, ingredientId] };
}

const portionsOf = (state: VariationState, id: string) =>
  state.addedIds.filter((x) => x === id).length;

/** An added ingredient between one portion and two ("Abbondante") */
export function toggleDouble(
  state: VariationState,
  ingredientId: string,
): VariationState {
  const next = portionsOf(state, ingredientId) > 1 ? 1 : 2;
  // the portions stay side by side, where the ingredient was first picked
  return {
    ...state,
    addedIds: state.addedIds.flatMap((id, i, all) => {
      if (id !== ingredientId) return [id];
      return all.indexOf(id) === i ? Array<string>(next).fill(id) : [];
    }),
  };
}

/**
 * Flatten the picks into the SelectedModifier[] a ticket line holds; a double
 * portion is two equal additions. More of an ingredient the dish already has
 * is named "abbondante …", so every screen and slip reads it as extra.
 *
 * Removals are emitted first (they read as corrections to the dish) and always
 * at price 0 — a removal is never a discount, which the DB also enforces. They
 * carry their listino price as `creditPrice`, so swapping one ingredient for
 * another of the same price costs nothing (lib/money.ts).
 * Anything no longer present in the dish or the pantry is dropped: an
 * ingredient deleted from the menu should not keep charging.
 */
export function variationsToModifiers(
  dishIngredients: VariationOption[],
  pantry: VariationOption[],
  state: VariationState,
): SelectedModifier[] {
  const dishById = new Map(dishIngredients.map((i) => [i.id, i]));
  const pantryById = new Map(pantry.map((i) => [i.id, i]));

  const removals = state.removedIds.flatMap((id) => {
    const opt = dishById.get(id);
    return opt
      ? [
          {
            ingredientId: id,
            name: opt.name,
            priceAdjustment: 0,
            isRemoval: true,
            // its listino price offsets an addition (swap), never deducts
            creditPrice: opt.price,
          },
        ]
      : [];
  });
  const additions = state.addedIds.flatMap((id) => {
    const opt = pantryById.get(id);
    return opt
      ? [
          {
            ingredientId: id,
            name: dishById.has(id) ? abundant(opt.name) : opt.name,
            priceAdjustment: opt.price,
            isRemoval: false,
          },
        ]
      : [];
  });
  return [...removals, ...additions];
}

/** An addition as the picker shows it: `price` counts both portions. */
export interface PickedAddition extends VariationOption {
  /** Two portions of it */
  doubled: boolean;
  /** Whether "Abbondante" is on offer for it */
  canDouble: boolean;
}

/**
 * The pantry as the "add" section should render it: the picked additions, plus
 * search suggestions for the query. Nothing is suggested until something is
 * typed — the pantry runs to a couple of hundred rows and browsing it was
 * slower than typing three letters.
 *
 * An ingredient stops at double (2026-12-23): one added once is suggested
 * again as "abbondante X", and so is one the dish already has, for its second
 * portion. Two exceptions. Where the pantry has its own "abbondante X" row,
 * that row and its house price are the only way to more. And an ingredient
 * taken off the dish is not suggested, or one line could carry it added AND
 * removed. Picked additions are returned apart from the suggestions and never
 * filtered, so a search never hides something the waiter has selected (and the
 * total always matches what is on screen).
 */
export function addablePantry(
  pantry: VariationOption[],
  dishIngredients: VariationOption[],
  state: VariationState,
  query: string,
  limit: number,
): { picked: PickedAddition[]; matches: VariationOption[]; hiddenCount: number } {
  const ownIds = new Set(dishIngredients.map((i) => i.id));
  const removedIds = new Set(state.removedIds);
  const names = new Set(pantry.map((i) => i.name.trim().toLowerCase()));
  const doubles = (i: VariationOption) =>
    !isAbundant(i.name) && !names.has(abundant(i.name.trim().toLowerCase()));

  const picked = pantry.flatMap((i) => {
    const portions = portionsOf(state, i.id);
    if (portions === 0) return [];
    const own = ownIds.has(i.id);
    return [
      {
        ...i,
        name: own ? abundant(i.name) : i.name,
        price: (toCents(i.price) * portions) / 100,
        doubled: portions > 1,
        canDouble: !own && doubles(i),
      },
    ];
  });
  const addable = pantry.flatMap((i) => {
    const portions = portionsOf(state, i.id) + (ownIds.has(i.id) ? 1 : 0);
    // `bare`: a second portion ranks where the ingredient itself does
    const bare = i.name.toLowerCase();
    if (portions === 0) return [{ option: i, bare }];
    if (portions > 1 || removedIds.has(i.id) || !doubles(i)) return [];
    return [{ option: { ...i, name: abundant(i.name) }, bare }];
  });
  const q = query.trim().toLowerCase();
  if (!q) return { picked, matches: [], hiddenCount: 0 };

  // Names starting with the query first, then a later word starting with it,
  // then anywhere: "sal" offers salame before "2 salsicce" before insalata.
  // Within a tier, priced rows first: those are the house's add-on list, the
  // free ones are mostly dish descriptions the listino import split into the
  // pantry ("involtino di speck … di bufala" must not beat "mozzarella di
  // bufala" to the Enter key). The sort is stable, so the rest stays A–Z.
  const tier = ({ option, bare }: (typeof addable)[number]) => {
    const name = option.name.toLowerCase();
    const t =
      name.startsWith(q) || bare.startsWith(q) ? 0 : name.includes(` ${q}`) ? 1 : 2;
    return t * 2 + (option.price > 0 ? 0 : 1);
  };
  const rest = addable
    .filter(({ option }) => option.name.toLowerCase().includes(q))
    .sort((a, b) => tier(a) - tier(b));
  return {
    picked,
    matches: rest.slice(0, limit).map(({ option }) => option),
    hiddenCount: Math.max(0, rest.length - limit),
  };
}

/** The note rapide to offer on a dish of `categoryId`: those limited to that
 * category plus those with no category at all (offered everywhere). A note
 * already on the line stays in the list even outside the filter — the editor
 * tells note rapide from free text by list membership, so dropping it would
 * turn it into a "nota personalizzata". Keeps `quickNotes` order. */
export function notesForCategory(
  quickNotes: string[],
  noteCategories: Record<string, string[]>,
  categoryId: string | null | undefined,
  current: string[] = [],
): string[] {
  return quickNotes.filter((n) => {
    const cats = noteCategories[n];
    if (!cats || cats.length === 0) return true;
    if (categoryId && cats.includes(categoryId)) return true;
    return current.includes(n);
  });
}

/** Toggle a note rapida on a line. The result follows the configured list's
 * order, not tap order, so the kitchen always reads them the same way round;
 * a note deleted from the list since goes last rather than vanishing. */
export function toggleNote(
  notes: string[],
  note: string,
  order: string[],
): string[] {
  const next = notes.includes(note)
    ? notes.filter((n) => n !== note)
    : [...notes, note];
  const rank = (n: string) => {
    const i = order.indexOf(n);
    return i < 0 ? order.length : i;
  };
  return next.sort((a, b) => rank(a) - rank(b));
}

export interface VariationPricePreview {
  /** How many priced ingredients are added (removals excluded); a double
   * portion is one, as on the picker's tab */
  addedCount: number;
  /** Straight sum of the additions — shown struck through when tapered */
  linearExtras: number;
  /** What is actually charged, on the diminishing scale */
  surcharge: number;
  /** True once the diminishing scale (or rounding down) has actually bitten */
  tapered: boolean;
  /** True when a removed ingredient offsets an addition (swap) */
  swapped: boolean;
  total: number;
}

/** Live price breakdown for the picker footer. Removals never deduct on
 * their own; they only offset a swapped-in addition. */
export function variationPricePreview(
  basePrice: number,
  selected: SelectedModifier[],
): VariationPricePreview {
  const linearExtras = addedIngredientsLinearSum(selected);
  const netExtras = addedIngredientsNetSum(selected);
  const surcharge = addedIngredientsSurcharge(selected);
  return {
    addedCount: new Set(
      selected
        .filter((m) => !m.isRemoval && m.priceAdjustment > 0)
        .map((m) => m.ingredientId),
    ).size,
    linearExtras,
    surcharge,
    tapered: surcharge < netExtras,
    swapped: netExtras < linearExtras,
    total: (toCents(basePrice) + toCents(surcharge)) / 100,
  };
}
