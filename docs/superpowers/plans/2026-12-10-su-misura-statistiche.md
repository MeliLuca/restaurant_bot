# Su misura statistics: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every su misura line that is sent keeps a frozen snapshot of the request in `order_items.custom_spec`. Statistiche → Menù groups these snapshots so the owner can see which combinations should become menu items.

**Architecture:**
- A nullable jsonb column, written in the same insert as the line.
- The snapshot is built in `draftToTicketLines` (the one funnel for both the search card and the AI dialog).
- It is carried by `TicketLine` → `TicketLineInput` → `insertOrderItems`.
- It is copied in the two row-copy paths: the `move_order_items` partial copy and `splitItemIntoFractions`.
- A pure aggregation function feeds a new card in the Menù tab.

**Tech Stack:**
- Next 14 / Node 18 and TypeScript;
- Supabase local (Postgres, PostgREST);
- zustand, vitest 1.6, recharts-free card UI;
- i18n dictionaries (it + en).

**Spec:** `docs/superpowers/specs/2026-12-10-su-misura-statistiche-design.md`

## Global Constraints

- **Branch:** `feat/suggeritore-variazioni`.
- **Never stage these** (the user's uncommitted files, or scratch):
  - `.claude/launch.json`
  - `docs/audit/`
  - `docs/gdpr/`
  - `.superpowers/`
- **Database:**
  - Never run `npx supabase db reset`: the local DB holds the real house menu.
  - Apply migrations with `npx supabase migration up`.
  - If it fails on an already-applied migration, see the migration-history note in memory. Do not reset.
- **Dev server:** never start a second `next dev` while `./rms` runs on :3000. To see changes, use `./rms restart` (production build).
- **The snapshot shape is fixed.** `CustomSpec` is
  `{ v: 1, origin: "search"|"ai", mode: "variation"|"custom", categoryId, categoryName, sourceText, ingredients: {id: string|null, name, implied}[], base: {menuItemId, name, price}, added: {id, name}[], removed: {id, name}[], overlap, proposedPrice }`.
  It holds ids and names only, never a copy of the menu.
- **Freezing and revenue:**
  - The snapshot is frozen when the line is added. Later edits of notes, variations or price never change it.
  - Revenue = `unit_price` × quantity. `proposedPrice` is reference only.
- **Counting:**
  - Every order counts except `status === "cancelled"` (same filter as `rankItems` and `modifierStats`).
  - A fraction row counts `quantity / fraction_of`.
  - Group key = category id + the sorted set of non-implied ingredients. A known ingredient is keyed by its id, an unknown one by `normalize(name)` from `@/lib/menu-search`.
- **Merging:** a line with `customSpec` never merges with a line without one.
- **Untouched screens:** cassa, cucina, conti and stampe must not start reading `custom_spec`. Their explicit column lists stay as they are.
- **i18n:** every new UI string goes in both `it` and `en` of `src/lib/i18n/dictionaries.ts`.
- **Commits:** each one ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Partial move of a Fuori menù line to another table.** The moved copy keeps both `custom_name` and `custom_spec`; today it loses the name. Pinned by Task 2's psql check.
2. **Tapping the base dish (or the same variations from the sheet) after a su misura variation line.** It must create a new line, not bump the su misura line's quantity. Pinned in Task 3.
3. **Unknown ingredient spelled differently** ("Nduja" vs "nduja", "pistacchio" vs "Pistacchio"). Both land in one group. Pinned in Task 4.
4. **A line split into 3 fractions.** It counts 1 dish, not 3, and its revenue still adds up to the original total. Pinned in Task 4.
5. **An emptied (cancelled) order and a deleted line.** Neither shows up. Pinned in Task 4: cancelled orders are skipped; a deleted line has no row, so nothing to test.

---

### Task 1: `CustomSpec` type and snapshot building

**Files:**
- Create: `src/lib/custom-dish/spec.ts`
- Modify: `src/lib/ai/order/ticket.ts` (`draftToTicketLines`)
- Modify: `src/stores/ticket-store.ts` (`TicketLine`)
- Modify: `src/components/menu/custom-dish-card.tsx`
- Modify: `src/components/ai/order-dialog.tsx`
- Test: `src/lib/custom-dish/spec.test.ts`
- Test: `src/lib/ai/order/ticket.test.ts` (new)

**Interfaces:**
- Produces:
  - `export interface CustomSpec` (shape in Global Constraints);
  - `export type CustomSpecOrigin = "search" | "ai"`;
  - `export function buildCustomSpec(p: CustomDishProposal, mode: "variation" | "custom", origin: CustomSpecOrigin): CustomSpec`;
  - `TicketLine.customSpec?: CustomSpec`;
  - `draftToTicketLines(draft, placeholders, origin: CustomSpecOrigin)`. The new third parameter is required.

- [ ] **Step 1: Write the failing tests.**
  - In `spec.test.ts`, build a `CustomDishProposal` fixture by hand: category Pizza; ingredients pomodoro (implied), mozzarella (implied), burrata (id `burrata`), crudo (id `crudo`) and "nduja" (id null); base "Burrata e crudo" at €9; modifiers `+ Pistacchio` (id `pist`) and `− Basilico` (id `bas`, isRemoval); price 10.5; overlap 0.6.
  - `buildCustomSpec(p, "variation", "search")` equals:
    `{ v: 1, origin: "search", mode: "variation", categoryId, categoryName: "Pizza", sourceText: p.sourceText, ingredients }`.
    `ingredients` = the 5 fixture ingredients in the same order as `{ id: ingredientId, name, implied }`, so "nduja" has `id: null`. Also `base: { menuItemId, name, price: 9 }`, `added: [{id:"pist", name:"Pistacchio"}]`, `removed: [{id:"bas", name:"Basilico"}]`, `overlap: 0.6`, `proposedPrice: 10.5`.
  - `buildCustomSpec(p, "custom", "ai").mode === "custom"`, and `added`/`removed` are the same as in variation mode.
  - The returned object shares no array references with `p`: mutating `p.ingredients` afterwards leaves the spec unchanged.
  - In `ticket.test.ts`, for a variation-mode draft and a custom-mode draft through `draftToTicketLines(draft, placeholders, "search")`:
    - each resulting line has `customSpec.mode` equal to the draft's mode, and `customSpec.origin === "search"`;
    - a `kind: "menu"` draft line has no `customSpec`;
    - custom mode with a waiter-edited `price: 12` gives a line with `unitPrice: 12` and `customSpec.proposedPrice === p.price`.

- [ ] **Step 2: Run them and see them fail.**
  `npx vitest run src/lib/custom-dish/spec.test.ts src/lib/ai/order/ticket.test.ts`. Expected: FAIL (module/export missing).

- [ ] **Step 3: Implement `buildCustomSpec` in `spec.ts`.**
  - `added` and `removed` come from `p.modifiers` split by `isRemoval`, keeping `{ id: ingredientId, name }` only.
- [ ] **Step 4: Thread the snapshot through.**
  - Add `customSpec?: CustomSpec` to `TicketLine`, with a doc comment: frozen request snapshot, written to `order_items.custom_spec`, never shown.
  - In `draftToTicketLines`, set `customSpec: buildCustomSpec(d.proposal, d.mode, origin)` on both custom-branch returns.
  - Pass `"search"` from `custom-dish-card.tsx` and `"ai"` from `order-dialog.tsx`.

- [ ] **Step 5: Run the tests and see them pass.**
  - Same vitest command: PASS.
  - `npx tsc --noEmit`: clean.

- [ ] **Step 6: Commit.**
  `feat(su-misura): snapshot the request on su misura ticket lines`

### Task 2: Persist and carry `custom_spec`

**Files:**
- Create: `supabase/migrations/20261210000000_order_items_custom_spec.sql`
- Modify: `src/lib/database.types.ts` (`order_items` Row/Insert/Update)
- Modify: `src/lib/orders/server-ops.ts` (`TicketLineInput`, `insertOrderItems`)
- Modify: `src/lib/api.ts` (`splitItemIntoFractions`)

**Interfaces:**
- Consumes: `CustomSpec` from Task 1.
- Produces:
  - column `order_items.custom_spec jsonb null`;
  - `TicketLineInput.customSpec?: CustomSpec`;
  - `OrderItem.custom_spec: CustomSpec | null` in the Row type.

- [ ] **Step 1: Write the migration.**
  - `alter table order_items add column custom_spec jsonb;` with no index, and a header comment saying why (analytics-only, over an already-fetched range).
  - Then `create or replace function move_order_items(...)`, copied whole from `supabase/migrations/20260928030000_move_order_items.sql`. The only change is in the partial-quantity insert, which adds `custom_name, custom_spec` to both the column list and the values (`row_.custom_name, row_.custom_spec`).
  - Keep the existing `grant execute` line.
  - Check the VAT migration `20261204010000_vat_rate_10.sql` does not redefine the function: grep for `function move_order_items`. Today only the 0928 file does.

- [ ] **Step 2: Apply it.**
  - Run `npx supabase migration up`.
  - Check: `psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -c "\d order_items"` shows `custom_spec | jsonb`.

- [ ] **Step 3: Write the psql check for the partial move (Review Focus 1).** Write it and run it before applying Step 1 (it fails on the missing column). It passes after Step 2.
  - The script lives at `scripts/checks/move-custom-line.sql` and runs inside `begin; … rollback;`.
  - It creates an order on a free table with one Fuori menù line: placeholder item, quantity 2, `custom_name` 'Pizza prova', `custom_spec` '{"v":1}'.
  - It calls `move_order_items` moving quantity 1 to another free table.
  - It selects the moved row. Expected: `custom_name = 'Pizza prova'` and `custom_spec->>'v' = '1'`.
  - Look up the RPC's argument order in the migration: `(uuid, jsonb, uuid, text, uuid)`.
  - Run it with `psql … -f scripts/checks/move-custom-line.sql`. Expected after Step 1: the select shows both values, with no rows left behind (rolled back).

- [ ] **Step 4: Update the code.**
  - `database.types.ts`: add `custom_spec` to Row (`CustomSpec | null`), Insert and Update (optional), importing the type.
  - `server-ops.ts`: add `customSpec?: CustomSpec` to `TicketLineInput`, and `custom_spec: l.customSpec ?? null` in the insert map.
  - `api.ts` `splitItemIntoFractions`: add `custom_name: item.custom_name, custom_spec: item.custom_spec` to each inserted row.

- [ ] **Step 5: Verify.**
  - `npx tsc --noEmit`: clean.
  - `npx vitest run`: all pass.
  - Re-run the psql check: PASS.

- [ ] **Step 6: Commit.**
  `feat(su-misura): store custom_spec on order lines, keep it (and custom_name) on partial moves and fractions`

### Task 3: Ticket merging rule

**Files:**
- Modify: `src/stores/ticket-store.ts` (`addItem`)
- Test: `src/stores/ticket-store.test.ts` (new; `vitest.config` includes `src/**/*.test.ts`)

**Interfaces:**
- Consumes: `TicketLine.customSpec` from Task 1.

- [ ] **Step 1: Write the failing tests (Review Focus 2).**
  - After `addLines([{ …base dish, modifiers: [+Pistacchio], customSpec }])`, call `addItem(baseItem, [+Pistacchio])`. The ticket then has 2 lines, and the su misura line keeps quantity 1.
  - `addItem(baseItem)` twice with no spec still gives one line with quantity 2 (no regression).
  - Reset the store between tests with `useTicketStore.setState(...)` from the initial state.
- [ ] **Step 2: Run them and see them fail.**
  `npx vitest run src/stores/ticket-store.test.ts`. Expected: the first test FAILs (one line, quantity 2).
- [ ] **Step 3: Implement.** Add `!l.customSpec &&` next to `!l.customName` in the `addItem` merge predicate, with a comment.
  - `addLines` already never merges, so it stays as it is.
- [ ] **Step 4: Run the tests and see them pass.** Same command: PASS.
- [ ] **Step 5: Commit.**
  `fix(ticket): a su misura line never absorbs a later tap`

### Task 4: `customDishStats` aggregation

**Files:**
- Modify: `src/lib/analytics/aggregate.ts`
- Test: `src/lib/analytics/custom-dish-stats.test.ts` (new)

**Interfaces:**
- Consumes: `AnalyticsOrder` / `AnalyticsOrderItem` from `src/lib/analytics-api.ts`. These now include `custom_spec` through `OrderItem`.
- Produces:

```ts
export interface CustomDishStat {
  key: string;                 // categoryId|sorted ingredient keys
  categoryName: string;
  ingredients: string[];       // non-implied names, first-seen order and spelling
  count: number;               // Σ quantity, fractions as quantity / fraction_of
  revenue: number;             // euros, Σ unit_price × quantity
  customCount: number;         // same counting, mode "custom"
  variationCount: number;      // same counting, mode "variation"
  lastAt: string;              // max order_items.created_at
  closest: { name: string; lines: number } | null; // most frequent base; lines = added + removed
}
export function customDishStats(orders: AnalyticsOrder[]): CustomDishStat[]
```

- [ ] **Step 1: Write the failing tests.** Use small hand-built `AnalyticsOrder` fixtures (only the fields read).
  - **Grouping:**
    - Two lines with the same category and ingredients `[crudo]`, one "custom" and one "variation", quantities 2 and 1, give one group: `count 3`, `customCount 2`, `variationCount 1`, `revenue` = Σ.
    - The same ingredients in a different category give a separate group.
  - **Unknown ingredients:** `{id:null, name:"Nduja"}` and `{id:null, name:"nduja"}` fall in the same group (Review Focus 3). `ingredients` shows the first-seen spelling.
  - **Implied ingredients:** they don't split groups. One line has pomodoro+mozzarella implied plus crudo, another only crudo; same category, same group.
  - **Fractions:** three rows from one split (quantity 1, `fraction_of` 3, unit_price 3.34/3.33/3.33) give `count 1` and `revenue 10.00` (Review Focus 4).
  - **Excluded lines:** a line on a `status: "cancelled"` order is ignored, and so is a line with `custom_spec: null`.
  - **Closest dish:** it is the base seen most often in the group; on a tie, the most recent line's base. `lines` = added + removed of that base's most recent snapshot.
  - **Sort order:** by count descending, then revenue descending.
- [ ] **Step 2: Run them and see them fail.**
  `npx vitest run src/lib/analytics/custom-dish-stats.test.ts`. Expected: FAIL (no export).
- [ ] **Step 3: Implement `customDishStats`.**
  - Do the arithmetic in cents (`toCents`, as the module already does) and convert back to euros.
  - Ingredient keys come from `normalize` in `@/lib/menu-search`.
- [ ] **Step 4: Run the tests and see them pass.**
  - Same command: PASS.
  - `npx tsc --noEmit`: clean.
- [ ] **Step 5: Commit.**
  `feat(analytics): aggregate su misura requests by category and ingredients`

### Task 5: "Su misura" card in Statistiche → Menù

**Files:**
- Modify: `src/components/analytics/menu-tab.tsx`
- Modify: `src/lib/i18n/dictionaries.ts` (`analytics.menu.*` in it and en)

**Interfaces:**
- Consumes: `customDishStats` and `CustomDishStat` from Task 4.

- [ ] **Step 1: Add the i18n keys** under `analytics.menu`, in both `it` and `en`:

| Key | it | en |
|---|---|---|
| `customTitle` | "Su misura" | "Made to order" |
| `customHint` | "Richieste fuori dal menù raggruppate per categoria e ingredienti: le più frequenti sono candidate a diventare un piatto." | "Off-menu requests grouped by category and ingredients — the most frequent are candidates for a new dish." |
| `customEmpty` | "Nessuna richiesta su misura nel periodo." | "No made-to-order requests in this period." |
| `customOffMenu` | "fuori menù {count}" | "off-menu {count}" |
| `customVariation` | "variazione {count}" | "variation {count}" |
| `customClosest` | "più vicina: {name} (+{lines})" | "closest: {name} (+{lines})" |
| `customLast` | "ultima: {date}" | "last: {date}" |
| `customShowAll` | "Mostra tutte ({count})" | "Show all ({count})" |

- [ ] **Step 2: Add the card in `menu-tab.tsx`,** after the modifiers card.
  - `const custom = useMemo(() => customDishStats(orders), [orders])`.
  - Use a `Card` with title `customTitle`, the hint in muted text, and a list of rows.
  - Each row shows:
    - `{categoryName} · {ingredients.join(", ")}`;
    - `×{count}`, formatting non-integer counts to 1 decimal;
    - `formatMoney(revenue)`;
    - the off-menu and variation counts, each shown only when > 0;
    - `customClosest` when `closest`;
    - `customLast` with the date formatted like the tab's other dates.
  - Show the first 20 rows, then a `customShowAll` button that expands the list.
  - When the list is empty, show `customEmpty`.
  - On the phone width (375px) the row wraps and nothing overflows. Follow the existing tab's list styling.
- [ ] **Step 3: Verify the build.**
  - `npx tsc --noEmit` and `npx next lint --dir src/components/analytics --dir src/lib/analytics`: clean.
  - `npx vitest run`: all pass.
- [ ] **Step 4: Verify end to end with real data.**
  - Run `./rms restart`. In the browser at localhost:3000, add to a test table:
    - one su misura from the POS search ("pizza burrata crudo pistacchio");
    - one Fuori menù from the phone order screen ("piadina con crudo").
  - Send the table to the kitchen.
  - With psql, check both rows have `custom_spec` with the right `origin`, `mode` and ingredients.
  - Open /analytics → Menù: both groups appear with ×1 and the right price.
  - Then remove the lines and cancel the test order so the house data stays clean. Cancel it through the app; if that isn't possible, delete the test order's rows with psql scoped to that order id.
  - Take a screenshot as proof.
- [ ] **Step 5: Commit.**
  `feat(analytics): Su misura section in the Menù tab`
