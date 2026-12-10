# Su misura — saving the requests for statistics

Date: 2026-12-10 · Branch: `feat/suggeritore-variazioni`

## Intent

When a waiter adds a dish the menu doesn't have (a "su misura"), the owner
wants it saved, with the ingredients that were asked for and the variations,
so that over time they can see which combinations come up often and decide
whether to put a new dish on the menu.

User decisions:

- Count **every su misura line**, both outcomes: "Fuori menù" lines and
  lines added as a base dish plus variations.
- Save it as a **"scheda" attached to the order line** (approach A below).
- It must not slow down the menu search or the database (agreed after a
  check: the column is empty on normal lines, and only the analytics page
  reads it).

## Goals

1. Every su misura line that is sent keeps a snapshot of the request:
   - the category;
   - the asked ingredients;
   - the variations relative to the base dish;
   - the base dish;
   - the outcome (Fuori menù or variation);
   - where it came from (search card or AI dialog);
   - the waiter's text.
2. A new "Su misura" section in Statistiche → Menù groups identical
   requests (same category and same ingredients). For each group it shows:
   - how many were ordered, and the revenue in the selected period;
   - the split between Fuori menù and variation;
   - the closest menu dish and how many variation lines it needs;
   - the last time it was ordered.
3. The snapshot follows the line in every operation that keeps it alive:
   - a partial move to another table;
   - splitting a line into fractions.

   When the line is deleted, the snapshot goes with it.

## Non-goals

- Variations picked by hand from the variation sheet. They stay outside, as
  today, because they are not "a dish we don't have".
- Changing how su misura lines price, print or appear in the cassa.
- A button to "turn this into a menu item". It could come later.
- Backfilling. Past lines have no snapshot, and the section starts empty.

## Anti-goals

- Counting requests that were never served. A line that is removed before
  sending, or deleted afterwards, must not count.
- Making existing screens (cassa, cucina, conti, stampe) heavier.
- A snapshot that changes when the menu or the prices change later.

## Approaches considered

- **A. `custom_spec` jsonb column on `order_items` (chosen).** It is saved
  in the same insert as the line and lives and dies with the line.
  Analytics already loads `order_items(*)`, so the section needs no new
  fetch. A null jsonb costs nothing on the other lines.
- **B. A separate `custom_dish_requests` table.** Querying is cleaner, but
  the table has to be kept in step with the order lines (removals, moves,
  storni), which risks counting requests that were never served.
- **C. Deriving from existing data. Rejected.** Variation lines can't be
  told apart from manual variations, and Fuori menù lines store no
  ingredients today.

## Design

### Data

Migration: `alter table order_items add column custom_spec jsonb;`
- It is nullable.
- There is no index: only analytics reads it, over a date range it already
  fetches.

Shape (`CustomSpec`, a TS type in `src/lib/custom-dish/`, version field for
the future):

```ts
{
  v: 1,
  origin: "search" | "ai",
  mode: "variation" | "custom",
  categoryId: string, categoryName: string,
  sourceText: string,                 // what the waiter typed
  ingredients: { id: string | null, name: string, implied: boolean }[],
  base: { menuItemId: string, name: string, price: number },
  added:   { id: string, name: string }[],   // relative to base
  removed: { id: string, name: string }[],
  overlap: number,                    // 0..1
  proposedPrice: number               // the suggester's price per unit
}
```

The snapshot stays small: ids and names only, never a copy of the menu.
`added` and `removed` are stored in both modes, because Fuori menù lines
have no `order_item_modifiers`.

### Where it is built and saved

- Both entry points already go through `draftToTicketLines` in
  `src/lib/ai/order/ticket.ts`:
  - the search card (`custom-dish-card.tsx`, POS and phone);
  - the AI dialog (`order-dialog.tsx`).

  There, each `kind: "custom"` draft line gets `customSpec` built from its
  `CustomDishProposal`, in both modes. The caller says the origin:
  `"search"` from the card, `"ai"` from the dialog.
- `TicketLine.customSpec?: CustomSpec` lives in `src/stores/ticket-store.ts`.
  Drafts hold whole `TicketLine`s, so they carry it for free. A line with a
  `customSpec` is never merged with another line, the same rule as
  `customName`.
- `TicketLineInput.customSpec` lives in `src/lib/orders/server-ops.ts`, and
  `insertOrderItems` writes `custom_spec`.
- Copies that must carry the snapshot:
  - **The `move_order_items` RPC**, partial-quantity branch: its insert
    copies an explicit column list. Add `custom_spec`, plus `custom_name`
    (see below).
  - **`splitItemIntoFractions`** in `src/lib/api.ts`: add `custom_spec`
    and `custom_name` to the inserted rows.
  - Other paths have nothing to carry:
    - a whole move updates `order_id`, so the snapshot stays on the row;
    - `syncCoperto` and `splitCopertoPerGuest` only touch coperto lines.
- **Found during recon (pre-existing bug, fixed in the same place):**
  - Both copies above already drop `custom_name`, so a partially moved or
    split Fuori menù line loses its name and prints as the placeholder.
    We touch exactly those statements, so `custom_name` is added there too.
  - `splitItemIntoFractions` also drops the modifiers. That is out of
    scope: fractions are a payment split, and the kitchen already has the
    slip.

### Statistics

- **Aggregation:** a pure function `customDishStats(orders)` in
  `src/lib/analytics/aggregate.ts`, next to `modifierStats`.
- **Which lines it reads:** lines with `custom_spec`, from the same orders
  and with the same status filter the other Menù stats use.
- **Group key:** category id + the sorted set of non-implied ingredients.
  A known ingredient is keyed by its id, an unknown one by its normalized
  name. The key ignores size: "maxi" never reaches `ingredients`.
- **Per group:**
  - `count` = Σ quantity, where fraction lines count as 1/fraction_of;
  - `revenue` = Σ unit_price × quantity;
  - `customCount` and `variationCount`;
  - `lastAt`;
  - a label of ingredient names, in the order first seen;
  - the most frequent base dish, with its number of variation lines
    (added + removed, from the snapshot).
- **UI:** a "Su misura" card in `menu-tab.tsx`.
  - It is a list sorted by count; with ties, by revenue.
  - Each row shows: category · ingredients, ×count, revenue, a small
    "fuori menù / variazione" split, and "più vicina: {base} (+N)".
  - When the period has no su misura lines, it shows an empty state.
  - New i18n keys go in both it and en.

```
Su misura — periodo selezionato
Piadina · crudo                     ×14  €91,00   fuori menù 3 · variazione 11   più vicina: Saporita (+2)
Pizza · burrata, crudo, pistacchio  ×9   €103,50  fuori menù 9                    più vicina: Burrata e crudo (+1)
```

## Constraints

- Next 14 / Node 18. Use the local Supabase migration workflow. Regenerate
  `database.types.ts`, or edit it by hand to match.
- Prices include IVA. Money is shown with `formatMoney`.
- Existing screens must not start reading `custom_spec`.
- Tests use vitest:
  - snapshot building in `ticket.test`;
  - aggregation in the analytics aggregate tests;
  - a psql check of the RPC copy.

## Settled after the builder check

- **Which orders count:** every order except cancelled ones. That is the
  filter the Menù tab already uses (`rankItems` in `stats-api.ts:126`,
  `modifierStats` in `aggregate.ts:210`). Open and unpaid orders count,
  because their lines were sent to the kitchen. The revenue chart's
  "paid only" filter is not the Menù tab's filter.
- **Deleted lines:** removals of sent lines are hard deletes
  (`setSentItemQuantity`, `api.ts:~980`), so a removed line leaves nothing
  behind. An order cancelled because it was emptied is excluded by the
  status filter.
- **Merging (builder's call):**
  - A line with `customSpec` merges only with a line whose `customSpec` is
    identical, compared field by field.
  - It never merges with a line without one, including a hand-picked line
    with the same base dish and modifiers.
  - The cassa −/+ stepper changes quantity on the same line, so nothing
    changes there.
  - This rule lives in `ticket-store` next to the `customName` check.
- **`proposedPrice`** is the suggester's price, kept for reference only.
  Revenue always comes from `order_items.unit_price` × quantity, which
  covers a waiter's price override.
- **The snapshot is frozen when the line is added.** Later edits of
  notes, variations or price don't touch it: it records what was asked.
- **Fractions:** a fraction row has quantity 1 and `fraction_of` = N. It
  counts quantity / N toward `count`, and its `unit_price` toward revenue.
- **Normalizing unknown-ingredient names:** reuse `normalize` from
  `src/lib/menu-search` (the same one the suggester uses).
- **`move_order_items`:** the new migration re-creates the whole function
  (`create or replace`) from `20260928030000_move_order_items.sql`, the only
  definition. It adds `custom_name` and `custom_spec` to the partial-copy
  insert.

## Left to the builder

- The exact component layout and i18n wording, within the sketch above.
- Whether `customDishStats` caps the list (e.g. top 50 with "mostra tutti").
- The test fixture details.
