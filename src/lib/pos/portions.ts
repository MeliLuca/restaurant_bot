/**
 * A double portion of an ingredient ("abbondante radicchio", 2026-12-23).
 *
 * There is no quantity on a variation: the ingredient is simply on the line
 * twice, two order_item_modifiers rows, so pricing, cambio tavolo and pausa
 * work as they are. Whoever shows a line to people folds the two into one row
 * here. Pure.
 */

/** The house word, already in the pantry as "abbondante mozzarella". Part of
 * an ingredient's name like the rest of it, so not translated. */
const WORD = "abbondante ";

export const isAbundant = (name: string) =>
  name.trim().toLowerCase().startsWith(WORD);

export const abundant = (name: string) =>
  isAbundant(name) ? name : `${WORD}${name}`;

/** A variation, as a pending line or as an order row holds it */
interface AnyModifier {
  name: string;
  isRemoval?: boolean;
  is_removal?: boolean;
}

/** One entry per variation as people read them: an ingredient added twice is
 * one "abbondante X" with the two amounts summed. `amounts` is indexed like
 * `mods` (lib/money modifierAmounts); `mod` is the first of the two. */
export function portionRows<M extends AnyModifier>(
  mods: M[],
  amounts: number[] = [],
): Array<{ key: string; mod: M; name: string; amount: number }> {
  const rows = new Map<string, { key: string; mod: M; name: string; amount: number }>();
  mods.forEach((mod, i) => {
    const removal = mod.is_removal ?? mod.isRemoval ?? false;
    const key = `${removal ? "-" : "+"}${mod.name.trim().toLowerCase()}`;
    const amount = amounts[i] ?? 0;
    const row = rows.get(key);
    if (!row) {
      rows.set(key, { key, mod, name: mod.name, amount });
      return;
    }
    if (!removal) row.name = abundant(mod.name);
    row.amount = Math.round((row.amount + amount) * 100) / 100;
  });
  return Array.from(rows.values());
}
