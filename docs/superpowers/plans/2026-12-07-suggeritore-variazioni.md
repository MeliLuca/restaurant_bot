# Suggeritore variazioni nella ricerca — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Typing ingredients in the menu search (POS and phone) shows one ready-made "su misura" proposal — a menu dish + variations, or a "Fuori menù" line — priced by the house rules, computed on the device.

**Architecture:** The pure custom-dish code moves out of `src/lib/ai/order/` into a client-safe `src/lib/custom-dish/` module with the new ranking rule (fewest variation lines → smallest price drift → most expensive). The AI order pipeline becomes a thin adapter over it; a new `suggestFromQuery` + hook + card plug it into both search screens. The "Fuori menù" placeholder gets a route outside the AI guard.

**Tech Stack:** Next 14 (app router), React, zustand ticket store, Supabase, vitest 1.6.1, i18n dictionaries in `src/lib/i18n`.

**Spec:** `docs/superpowers/specs/2026-12-07-suggeritore-variazioni-design.md`

## Global Constraints

- One proposal only, never a list in the UI.
- Ranking: (1) fewest variation lines (removals + additions); (2) smallest |final price − base price|; (3) highest final price.
- Candidates: only dishes that allow variations — gate on **key presence** `id in variations.byItem`, never on list length.
- "Fuori menù" only when the winner's overlap < `custom_dish_min_overlap` (default `0.5` when AI settings are not loaded); price = the winner's computed price.
- Every amount comes from listino/pantry prices through `unitPriceWithModifiers` (`src/lib/money.ts`); nothing invented.
- Works with the AI module off and without network after the menu is loaded.
- `src/lib/custom-dish/**` imports nothing from `@/lib/ai/**` or from server-only modules (supabase client).
- Every new UI string goes in both `it` and `en` in `src/lib/i18n/dictionaries.ts`.
- Do not run a second `next dev` while `./rms` serves :3000 (see memory "RMS project setup").

## Review Focus

1. Query still being typed ("burr") or a single ingredient with no category → no card, no flicker. Test in Task 3.
2. Query naming an existing dish exactly (winner needs 0 variations) → no card; the normal result is enough. Test in Task 3.
3. Unknown word in the query ("burrata xyz") → card still built from the known ingredients; the unknown word appears in the Fuori menù name/breakdown, priced 0, never blocks. Test in Task 1.
4. Two candidates tied on lines and drift → the more expensive wins, deterministically (then by id). Test in Task 1.
5. Menu with thousands of items → typing stays responsive (deferred value; no work for queries < 2 known ingredients). Checked in Task 4 verification.

---

### Task 1: Client-safe custom-dish library with the new ranking

**Files:**
- Create: `src/lib/custom-dish/text.ts` (moved from `src/lib/ai/order/text.ts`, unchanged content)
- Modify: `src/lib/ai/order/text.ts` → `export * from "@/lib/custom-dish/text";`
- Create: `src/lib/custom-dish/propose.ts`
- Test: `src/lib/custom-dish/propose.test.ts`

**Interfaces:**
- Produces:
  - `interface DishData { categories: Category[]; items: MenuItemView[]; variations: VariationData }` (exported from `propose.ts`; `items` must already exclude coperto and placeholders)
  - `askedIngredients(phrases: string[], removed: string[], category: Category, data: DishData, opts?: { bianca?: boolean }): AskedIngredient[]` — same behaviour as today, but the pool is `pantry` + all `byItem` lists (no `itemIngredients`).
  - `overlapWith(asked, dishIds): number` — unchanged.
  - `variationFor(item, asked, data: DishData): { modifiers: SelectedModifier[]; price: number }` — own ingredients from `data.variations.byItem[item.id]`.
  - `interface Candidate { item: MenuItemView; category: Category; asked: AskedIngredient[]; overlap: number; modifiers: SelectedModifier[]; price: number; lines: number; drift: number }`
  - `rankCandidates(phrases: string[], removed: string[], categoryIds: string[] | null, data: DishData, opts?: { bianca?: boolean }): Candidate[]` — candidates = items with `id in byItem`, restricted to `categoryIds` when not null; `asked` computed **per candidate's category** (implied pizza base only for code-named categories); sorted lines ↑, drift ↑ (cents), price ↓, `item.id` ↑.
  - `proposeCustomDish(input: { categoryIds: string[] | null; phrases: string[]; removed?: string[]; quantity?: number; sourceText?: string; name?: string; bianca?: boolean }, data: DishData, minOverlap: number): CustomDishProposal | null` — returns `null` when no asked ingredient is known (non-implied) or there are no candidates; `mode = winner.overlap >= minOverlap ? "variation" : "custom"`; `base.allowsVariations` always `true`; `similar` = top 3 candidates; `breakdown` as today (move `breakdownRows`, `labelOf`).
  - `CustomDishProposal` / `PriceBreakdownRow` types stay in `src/lib/ai/contracts/order.ts` (type-only import is allowed: it has no runtime code). If that file has runtime imports from `@/lib/ai`, move the two types to `src/lib/custom-dish/types.ts` and re-export from contracts.

- [ ] **Step 1: Write the failing tests** with a small in-memory `DishData` fixture (category "Pizze" code-named, category "Piadine"; pantry with priced burrata 3.00, crudo 2.50, pistacchio 1.50, salame 2.00, pomodoro 0, mozzarella 0):
  - `fewest lines wins`: dish A = pomodoro, mozzarella, burrata, crudo (€9) and dish B = pomodoro, mozzarella (€6); asked "burrata crudo pistacchio" in Pizze → winner A, `lines === 1`.
  - `tie on lines → smaller drift`: two dishes each needing 1 line, one whose final price moves less from its base → that one wins.
  - `tie on lines and drift → more expensive wins`: expect winner with the higher `price`.
  - `fuori menù under threshold`: minOverlap 0.9, poor match → `mode === "custom"` and `price` equals the winner's `variationFor` price.
  - `non-variation dishes are never bases`: an item absent from `byItem` with a perfect match is not the winner.
  - `all categories when categoryIds is null`: asked "crudo" + Piadine-only ingredient → winner from Piadine.
  - `unknown word kept`: "burrata xyz" → proposal not null, `ingredients` contains `{ name: "xyz", ingredientId: null }`.
- [ ] **Step 2: Run** `npx vitest run src/lib/custom-dish` — expected FAIL (module not found).
- [ ] **Step 3: Implement** `propose.ts` and move `text.ts` as specified.
- [ ] **Step 4: Run** `npx vitest run src/lib/custom-dish` — expected PASS. Run `npx tsc --noEmit` — expected no new errors.
- [ ] **Step 5: Commit** `feat(custom-dish): client-safe library with fewest-lines ranking`

### Task 2: AI order pipeline uses the library

**Files:**
- Modify: `src/lib/ai/order/custom-dish.ts` (becomes re-exports + adapter: `OrderData` satisfies `DishData`)
- Modify: `src/lib/ai/order/match.ts:288,489`, `src/lib/ai/order/parse.ts:235,248` — pass `categoryIds: [categoryId]` to `proposeCustomDish`
- Modify: `src/app/api/ai/order/price/route.ts` if it calls the old signature

**Interfaces:**
- Consumes: Task 1 `proposeCustomDish`, `askedIngredients`, `overlapWith`.

- [ ] **Step 1:** Replace the old implementations with imports from `@/lib/custom-dish/propose`; delete the moved code from `custom-dish.ts`.
- [ ] **Step 2: Run** `npx tsc --noEmit && npx vitest run` — expected PASS.
- [ ] **Step 3: Smoke** with `./rms` running: `curl -s -X POST localhost:3000/api/ai/order/price -H 'content-type: application/json' -d '{"text":"pizza con burrata, crudo e pistacchio"}'` — expected a proposal whose `base` follows the new rule (fewest `modifiers`).
- [ ] **Step 4: Commit** `refactor(ai-order): custom dish via shared library, new ranking`

### Task 3: Query → suggestion

**Files:**
- Create: `src/lib/custom-dish/suggest.ts`
- Test: `src/lib/custom-dish/suggest.test.ts`

**Interfaces:**
- Consumes: Task 1 `proposeCustomDish`, `DishData`; `mentionedCategories`, `splitPhrases`, `sigWords` from `./text`.
- Produces: `suggestFromQuery(query: string, data: DishData, minOverlap: number): CustomDishProposal | null`
  - categories from `mentionedCategories(query, data.categories)` (null when none); their words removed from the text;
  - text after the word "senza" → `removed` phrases; the rest → `splitPhrases`;
  - returns `null` unless (≥ 2 known non-implied ingredients) or (a category + ≥ 1 known ingredient);
  - returns `null` when the proposal is `mode: "variation"` with 0 modifiers.

- [ ] **Step 1: Write the failing tests** (reuse Task 1 fixture):
  - `"burr"` → `null`; `"burrata"` → `null`; `"pizza burrata"` → not null.
  - `"burrata crudo pistacchio"` → winner A with one addition.
  - `"pizza burrata crudo"` when dish A has exactly pomodoro, mozzarella, burrata, crudo → `null` (0 variations).
  - `"pizza crudo senza mozzarella"` → modifiers include a removal of mozzarella.
- [ ] **Step 2: Run** `npx vitest run src/lib/custom-dish/suggest.test.ts` — expected FAIL.
- [ ] **Step 3: Implement** `suggestFromQuery`.
- [ ] **Step 4: Run** the same command — expected PASS.
- [ ] **Step 5: Commit** `feat(custom-dish): suggestion from a search query`

### Task 4: Placeholder route outside AI, hook and card in both search screens

**Files:**
- Create: `src/app/api/menu/custom-item/route.ts` (same body as `/api/ai/order/custom-item`, without `guardAi`; reuse `ensureCustomItem`)
- Create: `src/hooks/use-custom-dish-suggestion.ts`
- Create: `src/components/menu/custom-dish-card.tsx`
- Modify: `src/app/pos/page.tsx` (~line 197–211, card above `MenuList` when `hasTarget`)
- Modify: `src/mobile/components/order-screen.tsx` (card above results, near `MenuSearchBar` ~line 274)
- Modify: `src/lib/i18n/dictionaries.ts` (keys `customDish.title` "Su misura"/"Custom", `customDish.add` "Aggiungi"/"Add", `customDish.offMenu` "Fuori menù"/"Off menu")

**Interfaces:**
- Consumes: Task 3 `suggestFromQuery`; `useMenuData()`; `useAiModule().settings?.custom_dish_min_overlap ?? 0.5`; `useTicketStore` `addItem(item, modifiers)` / `addLines(lines)`; `draftToTicketLines` pattern from `order-dialog.tsx` for the off-menu line (`customName`, placeholder `menuItemId`, computed unit price).
- Produces:
  - `useCustomDishSuggestion(query: string, data: DishData): CustomDishProposal | null` — runs on `useDeferredValue(query)`, memoized on data identity.
  - `<CustomDishCard proposal onAdded? />` — shows title, base name (or free name in "Fuori menù"), the variation rows (`+ X` / `− X`), price, "Aggiungi"; gated by `usePermission("take_orders")`.

- [ ] **Step 1:** Add the route; `curl -s -X POST localhost:3000/api/menu/custom-item -d '{"categoryId":"<a real id>"}' -H 'content-type: application/json'` with the AI module **off** → 200 with `menuItemId`.
- [ ] **Step 2:** Implement hook, card, i18n keys; wire into both screens; after "Aggiungi" clear the search query (both screens already own `setQuery`).
- [ ] **Step 3: Run** `npx tsc --noEmit && npx vitest run && npm run lint` — expected PASS.
- [ ] **Step 4: Verify in the built-in browser** (preview of the running app on :3000): POS desktop and phone width 375px, AI module off:
  - type "burrata crudo pistacchio" → one card with base + variations + price; "Aggiungi" adds one line whose price matches the card;
  - type a query below the threshold → card says "Fuori menù", added line carries the free name;
  - type quickly on the full menu → no visible lag; console has no errors.
- [ ] **Step 5: Commit** `feat(pos): su-misura suggestion in menu search (POS + phone)`
