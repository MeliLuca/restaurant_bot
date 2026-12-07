// Custom dish from the menu search box (client-safe, pure, cheap enough to run
// on every keystroke): the waiter types ingredients, we propose ONE "su misura"
// dish. Null unless the text says enough: two known ingredients, or a category
// plus one known ingredient (a removal after "senza" counts).

import { normalize } from "@/lib/menu-search";
import type { CustomDishProposal } from "@/lib/ai/contracts/order";
import { ingredientPool, proposeCustomDish, sizeWords, type DishData } from "./propose";
import { mentionedCategories, resolvePhrases, splitPhrases } from "./text";

export function suggestFromQuery(
  query: string,
  data: DishData,
  minOverlap: number,
): CustomDishProposal | null {
  const text = query.trim();
  if (!text) return null;

  const mention = mentionedCategories(text, data.categories);
  const categoryIds = mention.categories.length ? mention.categories.map((c) => c.id) : null;
  const categoryWords = new Set(mention.words);
  const dropCategoryWords = (s: string) =>
    s
      .split(/\s+/)
      .filter((tok) => !categoryWords.has(normalize(tok)))
      .join(" ");

  // "bianca" is a flag, not an ingredient (as in the AI matcher)
  const bianca = /\bbianc[ah]e?\b/i.test(text);
  const clean = text.replace(/\bbianc[ah]e?\b/gi, " ");
  // a "senza" segment ends at con/col/with/+/comma: what follows is asked again
  const [first, ...segments] = clean.split(/\bsenza\b/i);
  let askedText = first;
  const removedText: string[] = [];
  segments.forEach((seg) => {
    const m = seg.match(/\s+(?:con|col|with)\s+|[+,]/i);
    const at = m?.index ?? seg.length;
    removedText.push(seg.slice(0, at));
    if (m) askedText += `, ${seg.slice(at + m[0].length)}`;
  });
  // size words ("maxi", "normale") pick the size of a dish, never an ingredient
  const sizes = sizeWords(data);
  const size: string[] = [];
  const dropSizeWords = (s: string) =>
    s
      .split(/\s+/)
      .filter((tok) => {
        if (!sizes.has(normalize(tok))) return true;
        size.push(normalize(tok));
        return false;
      })
      .join(" ");
  const phrases = splitPhrases(dropSizeWords(dropCategoryWords(askedText)));
  const removed = splitPhrases(dropCategoryWords(removedText.join(",")));

  // cheap exit before any ranking: is enough of the text a known ingredient?
  const pool = ingredientPool(data);
  const known = new Set(resolvePhrases(phrases, pool).found.map((f) => f.ingredient.id));
  const knownRemoved = resolvePhrases(removed, pool).found.length;
  const enough = known.size >= 2 || (categoryIds !== null && known.size + knownRemoved >= 1);
  if (!enough) return null;

  const proposal = proposeCustomDish(
    { categoryIds, phrases, removed, sourceText: text, bianca, size },
    data,
    minOverlap,
  );
  if (!proposal) return null;
  if (proposal.mode === "variation" && proposal.modifiers.length === 0) return null;
  return proposal;
}
