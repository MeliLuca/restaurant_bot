# Form composizione (insalate) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Piatti col flag "Composizione" aprono al tocco un form a bottoni per togliere/aggiungere ingredienti, con regola prezzo dedicata (+€1,50 per aggiunta, scambio gratis, +€0,50 se l'aggiunto supera il tolto di più di €1, mai sotto il prezzo piatto).

**Architecture:** Regola prezzo pura in `src/lib/money.ts`, usata sia dall'anteprima client (`lineUnitPrice`) sia dal server (`insertOrderItems`, autoritativo: legge flag + regole dal DB). Ogni `order_items` salva `pricing_rule` ('standard' | 'compose'). Form nuovo condiviso `src/components/compose/compose-form.tsx` con due gusci (Dialog POS, schermo intero telefono); editor variazioni esistente intatto.

**Tech Stack:** Next.js 14, React, Zustand (`ticket-store`), Supabase (Postgres migrations + PostgREST), Vitest, Tailwind/shadcn.

**Spec:** `docs/superpowers/specs/2026-12-16-form-composizione-insalata-design.md`

## Global Constraints

- Start only after the uncommitted work on `dev` is committed; branch `feat/composizione-insalata` from `dev`. Stage files by explicit path (shared checkout).
- Piatti senza flag: prezzo e comportamento identici a oggi (regola log2 + scambio + floor 10c).
- Default regole: `compose_add_price = 1.50`, `compose_swap_surcharge = 0.50`, `compose_swap_threshold = 1.00`; soglia **stretta** (`diff > threshold`); diff conta solo se aggiunto più caro del tolto.
- Prezzo compose ≥ prezzo piatto, sempre. Nessun floor 10c sulla regola compose.
- Migration: nessun dato di produzione. Seed dev (`supabase/seed.sql`, in fondo): `compose_on_open = true` + `allows_variations = true` **solo** per "Insalatona base" (id `30000000-0000-0000-0000-000000000075`). "Insalata di pollo" invariata.
- i18n: ogni chiave nuova in `it` **e** `en` di `src/lib/i18n/dictionaries.ts`.
- `is_removal` è il discriminante tolto/aggiunto, mai il segno di `price_adjustment`. Tolti salvati con `price_adjustment = 0`.
- Verifica browser solo su dev `./rms` :3001. Mai :3000 (produzione). Mai un secondo `next dev` mentre `./rms` gira.

## Review Focus

1. Tocco su piatto compose senza tavolo/asporto scelto → toast di errore come oggi, il form **non** si apre (Task 5, Task 6).
2. Conferma senza cambiare niente → una riga a prezzo piatto, `pricing_rule = 'compose'`, nessun modificatore (Task 3, Task 5).
3. Aggiunta di ingrediente con listino €0 → costa comunque €1,50; tolto con listino €0 vale comunque come scambio (Task 1).
4. Ordine QR / AI / divisione / spostamento di una riga compose → prezzo calcolato dal server con regola compose, `pricing_rule` conservato nelle copie (Task 3).
5. Riga compose con prezzo base cambiato da utente con `override_price` → extra calcolato sopra il nuovo base (Task 4).

---

### Task 1: Regola prezzo compose (pura)

**Files:**
- Modify: `src/lib/money.ts`
- Test: `src/lib/money-compose.test.ts`

**Interfaces:**
- Consumes: `PricedModifier` (esistente: `priceAdjustment` = listino per aggiunte, `isRemoval`, `creditPrice` = listino del tolto), `toCents`.
- Produces:
  - `interface ComposeRules { addPrice: number; swapSurcharge: number; swapThreshold: number }` (euro)
  - `const DEFAULT_COMPOSE_RULES: ComposeRules = { addPrice: 1.5, swapSurcharge: 0.5, swapThreshold: 1 }`
  - `composeCharges(modifiers: PricedModifier[], rules: ComposeRules): number[]` — euro addebitati per modificatore, stesso indice dell'input; tolti sempre 0.
  - `composeSurcharge(modifiers: PricedModifier[], rules: ComposeRules): number` — somma di `composeCharges`, in euro, arrotondata ai centesimi.

- [ ] **Step 1: Write the failing tests**

Fixture: `const add = (p: number) => ({ priceAdjustment: p })`, `const rm = (p: number) => ({ priceAdjustment: 0, isRemoval: true, creditPrice: p })`, `R = DEFAULT_COMPOSE_RULES`.

```ts
it("spec examples", () => {
  expect(composeSurcharge([add(1.5), add(1)], R)).toBe(3);            // + tonno + uova
  expect(composeSurcharge([rm(1), add(1.5)], R)).toBe(0);              // diff 0,50
  expect(composeSurcharge([rm(1), add(2.5)], R)).toBe(0.5);            // diff 1,50
  expect(composeSurcharge([rm(1), add(2)], R)).toBe(0);                // diff 1,00 esatta
  expect(composeSurcharge([rm(1), rm(1), add(1.5)], R)).toBe(0);
  expect(composeSurcharge([rm(1), add(1.5), add(1)], R)).toBe(1.5);
  expect(composeSurcharge([rm(1)], R)).toBe(0);
  expect(composeSurcharge([], R)).toBe(0);
});
it("listino 0 still counts", () => {
  expect(composeSurcharge([add(0)], R)).toBe(1.5);
  expect(composeSurcharge([rm(0), add(0.5)], R)).toBe(0);
});
it("cheaper addition never discounts", () => {
  expect(composeSurcharge([rm(3), add(0.5)], R)).toBe(0);
});
it("pairs to the customer's advantage", () => {
  // rm 1 can make add 1.5 free; rm 2.5 makes either free → both free
  expect(composeSurcharge([rm(1), rm(2.5), add(3), add(1.5)], R)).toBe(0);
});
it("charges sum to surcharge and removals are 0", () => { /* same inputs, sum(composeCharges) === composeSurcharge, removal indexes 0 */ });
it("matches brute force on 5k random cases", () => {
  // random 0..4 removals, 0..4 additions, listino in {0,0.5,1,1.5,2,2.5,3}
  // brute force: every assignment of additions to distinct removals or none,
  // cost = Σ(unmatched addPrice) + Σ(matched with diff > T ? swapSurcharge : 0); take min
});
it("custom rules respected", () => {
  expect(composeSurcharge([add(1)], { addPrice: 2, swapSurcharge: 1, swapThreshold: 0.5 })).toBe(2);
  expect(composeSurcharge([rm(1), add(2)], { addPrice: 2, swapSurcharge: 1, swapThreshold: 0.5 })).toBe(1);
});
```

- [ ] **Step 2: Run** `npx vitest run src/lib/money-compose.test.ts` — Expected: FAIL (`composeSurcharge` not exported).

- [ ] **Step 3: Implement in `src/lib/money.ts`**

Work in cents. Matching (neighbourhoods are nested: addition `a` pairs free with removal `r` iff `a - r <= T`, so pricier additions have fewer free partners):

```
adds = additions sorted by listino desc; rems = removals' creditPrice sorted desc
1. free pass: for each add in adds (desc): take the SMALLEST unused rem with a - r <= T → charge 0
2. paid pass: each still-unmatched add (desc) takes any unused rem → charge swapSurcharge
3. leftover adds → addPrice
```

Optimal only while `swapSurcharge <= addPrice`; the DB check (Task 2) and settings validation (Task 7) guarantee it, so no fallback. Brute-force test is the proof.

- [ ] **Step 4: Run** same command — Expected: PASS. Also `npx vitest run` — no other test breaks.

- [ ] **Step 5: Commit**

```bash
git add -- src/lib/money.ts src/lib/money-compose.test.ts
git commit -m "feat(compose): regola prezzo insalata composta" -- src/lib/money.ts src/lib/money-compose.test.ts
```

---

### Task 2: Schema + seed + tipi

**Files:**
- Create: `supabase/migrations/20261217000000_compose_dishes.sql`
- Modify: `supabase/seed.sql` (blocco in fondo), `src/lib/database.types.ts`

**Interfaces:**
- Produces (DB):
  - `menu_items.compose_on_open boolean not null default false`
  - `menu_item_suggested_ingredients (menu_item_id uuid fk menu_items on delete cascade, ingredient_id uuid fk ingredients on delete cascade, sort_order int not null default 0, primary key (menu_item_id, ingredient_id))`, RLS + policies copiate da `menu_item_ingredients`; aggiunta alla publication realtime solo se `menu_item_ingredients` lo è.
  - `restaurant_settings.compose_add_price numeric(10,2) not null default 1.50 check (>= 0)`, `compose_swap_surcharge numeric(10,2) not null default 0.50 check (>= 0)`, `compose_swap_threshold numeric(10,2) not null default 1.00 check (>= 0)`, più `check (compose_swap_surcharge <= compose_add_price)`.
  - `order_items.pricing_rule text not null default 'standard' check (pricing_rule in ('standard','compose'))`.
  - `move_order_items`: `create or replace` dalla definizione più recente (`20261210000000_order_items_custom_spec.sql`) con `pricing_rule` copiato in ogni `insert into order_items`.
- Produces (TS): tipi Row/Insert/Update aggiornati per le 4 tabelle + nuova tabella.

- [ ] **Step 1: Write migration** come sopra. Nessun dato.
- [ ] **Step 2: Seed dev** — in fondo a `supabase/seed.sql`: `update menu_items set compose_on_open = true, allows_variations = true where id = '30000000-0000-0000-0000-000000000075';` + 6 righe `menu_item_suggested_ingredients` per lo stesso piatto scelte fra ingredienti esistenti nel seed (es. uova, mozzarella, olive nere, pollo, feta, mais se presenti; usare gli id reali del seed).
- [ ] **Step 3: Apply on dev**

Run: `npx supabase db reset` (dev stack only) then
`PGPASSWORD=postgres psql -h 127.0.0.1 -p 54322 -U postgres -d postgres -c "select name, compose_on_open from menu_items where compose_on_open"`
Expected: una riga, `Insalatona base | t`.
Run: `... -c "select pricing_rule from order_items limit 1"` — Expected: nessun errore.

- [ ] **Step 4: Update `database.types.ts`** (rigenerare con `npx supabase gen types typescript --local` se è il flusso del repo, altrimenti a mano) e `npx tsc --noEmit` — Expected: 0 errori.

- [ ] **Step 5: Commit**

```bash
git add -- supabase/migrations/20261217000000_compose_dishes.sql supabase/seed.sql src/lib/database.types.ts
git commit -m "feat(compose): schema piatti a composizione + pricing_rule" -- supabase/migrations/20261217000000_compose_dishes.sql supabase/seed.sql src/lib/database.types.ts
```

---

### Task 3: Prezzo autoritativo lato server

**Files:**
- Modify: `src/lib/orders/server-ops.ts`, `src/lib/api.ts` (copie righe ~1182 divisione unità e ~1278 divisione quote)
- Test: `src/lib/orders/price-line.test.ts`

**Interfaces:**
- Consumes: `composeCharges`, `composeSurcharge`, `ComposeRules`, `DEFAULT_COMPOSE_RULES` (Task 1); colonne Task 2.
- Produces:
  - `priceLine(line: TicketLineInput, compose: ComposeRules | null): { unitPrice: number; adjustments: number[]; pricingRule: "standard" | "compose" }` (pura, esportata da `server-ops.ts`). `compose === null` → `unitPriceWithModifiers` come oggi, `adjustments` = `priceAdjustment` originali. Altrimenti `unitPrice = base + composeSurcharge`, `adjustments = composeCharges` (tolti 0).
  - `insertOrderItems` (stessa firma): legge in un'unica query `menu_items(id, compose_on_open)` per i `menuItemId` del batch e, se almeno uno è compose, `restaurant_settings` (3 colonne; assenti → `DEFAULT_COMPOSE_RULES`); scrive `unit_price`, `pricing_rule`, e `price_adjustment` = `adjustments[i]`.

- [ ] **Step 1: Failing tests** in `price-line.test.ts`:

```ts
const line = { menuItemId: "x", unitPrice: 9, quantity: 1, modifiers: [
  { ingredientId: "c", name: "carote", priceAdjustment: 0, isRemoval: true, creditPrice: 1 },
  { ingredientId: "t", name: "tonno", priceAdjustment: 1.5, isRemoval: false },
  { ingredientId: "u", name: "uova", priceAdjustment: 1, isRemoval: false },
]};
expect(priceLine(line, DEFAULT_COMPOSE_RULES)).toEqual({ unitPrice: 10.5, adjustments: [0, 0, 1.5], pricingRule: "compose" });
// standard path unchanged
expect(priceLine(line, null).pricingRule).toBe("standard");
expect(priceLine(line, null).unitPrice).toBe(unitPriceWithModifiers(9, line.modifiers));
// no modifiers
expect(priceLine({ ...line, modifiers: [] }, DEFAULT_COMPOSE_RULES)).toEqual({ unitPrice: 9, adjustments: [], pricingRule: "compose" });
```
(`adjustments` order: whichever addition the pairing makes free; assert with `toContain`/sum if the pairing picks differently — sum must be 1.5, removal index 0.)

- [ ] **Step 2: Run** `npx vitest run src/lib/orders/price-line.test.ts` — FAIL.
- [ ] **Step 3: Implement** `priceLine` + wire into `insertOrderItems`. Update the header comment ("unit_price is always base + modifiers through `priceLine`…").
- [ ] **Step 4: Copy paths** — in `src/lib/api.ts` add `pricing_rule: item.pricing_rule` to the two `order_items.insert` that copy an existing line (split units, split shares). The coperto insert (~613) stays default.
- [ ] **Step 5: Run** `npx vitest run` + `npx tsc --noEmit` — PASS / 0 errors.
- [ ] **Step 6: DB check on dev** — via `./rms` :3001 POS, send Insalatona base with − carote + tonno + uova, then
`psql ... -c "select oi.unit_price, oi.pricing_rule, m.name, m.price_adjustment, m.is_removal from order_items oi join order_item_modifiers m on m.order_item_id = oi.id order by oi.created_at desc limit 3"`
Expected: `10.50 | compose`, carote `0 | t`, one addition `0`, the other `1.50`. (Can wait until Task 5 makes the UI exist; then run it there.)
- [ ] **Step 7: Commit** (explicit paths: `server-ops.ts`, `api.ts`, `price-line.test.ts`).

---

### Task 4: Dati + ticket-store

**Files:**
- Modify: `src/lib/api.ts` (`fetchVariationData`, `VariationData`), `src/stores/ticket-store.ts`, `src/lib/menu-display.ts` (solo se `MenuItemView` non porta già i campi del menu item)
- Test: `src/stores/ticket-store.test.ts`

**Interfaces:**
- Consumes: Task 1 exports; Task 2 columns.
- Produces:
  - `VariationData.compose: Record<string /*menuItemId*/, { suggested: VariationOption[] }>` — key presence = piatto compose (stessa convenzione di `byItem`); `suggested` ordinati per `sort_order`, poi nome; solo ingredienti `is_available`.
  - `VariationData.composeRules: ComposeRules` (da `restaurant_settings`, fallback `DEFAULT_COMPOSE_RULES`).
  - `TicketLine.compose?: ComposeRules` — snapshot regole; presenza = riga compose.
  - `addComposedLine(item, modifiers: SelectedModifier[], notes: string[], quantity: number, rules: ComposeRules): void` nello store — crea **sempre** una riga nuova (mai merge).
  - `lineUnitPrice(line)`: se `line.compose` → `unitPrice + composeSurcharge(modifiers, line.compose)`; altrimenti come oggi.
  - Ogni `addItem` successivo non si fonde in una riga con `compose`.
  - Il payload di invio (`unitPrice: lineUnitPrice(l)` in `pos/page.tsx`, `ticket-panel.tsx`) resta invariato: il server ricalcola comunque.

- [ ] **Step 1: Failing tests** in `ticket-store.test.ts`:
  - `addComposedLine` due volte con stesso piatto e modificatori → 2 righe.
  - `addItem` dello stesso piatto dopo una riga compose → riga separata.
  - `lineUnitPrice` di riga compose base 9, − carote(1) + tonno(1.5) + uova(1) → 10.5.
  - override prezzo (`setLinePrice` a 10) su quella riga → 11.5.
- [ ] **Step 2: Run** `npx vitest run src/stores/ticket-store.test.ts` — FAIL.
- [ ] **Step 3: Implement.** `fetchVariationData` adds two parallel queries: `menu_items select id, menu_item_suggested_ingredients(sort_order, ingredients(id,name,price,is_available)) eq compose_on_open true` and `restaurant_settings select compose_*`.
- [ ] **Step 4: Run** tests + `npx tsc --noEmit` — PASS.
- [ ] **Step 5: Commit** (explicit paths).

---

### Task 5: ComposeForm + POS

**Files:**
- Create: `src/components/compose/compose-form.tsx`, `src/components/pos/compose-dialog.tsx`
- Modify: `src/app/pos/page.tsx` (`handleAdd`), `src/components/pos/ticket-panel.tsx` (matita), `src/lib/i18n/dictionaries.ts`

**Interfaces:**
- Consumes: `seedVariations`, `toggleRemoval`, `toggleAddition`, `toggleNote`, `addablePantry`, `variationsToModifiers` (`src/lib/pos/variation-selection.ts`); `REMOVED_TONE`, `ADD_ICON_TONE` (`src/components/variations/variation-tabs.tsx`); `composeCharges`, `composeSurcharge`; Task 4 store + data.
- Produces:
  - `ComposeForm` props: `{ itemName: string; basePrice: number; dishIngredients: VariationOption[]; suggested: VariationOption[]; pantry: VariationOption[]; rules: ComposeRules; quickNotes: string[]; initialModifiers?: SelectedModifier[]; initialNotes?: string[]; initialQuantity?: number; showQuantity: boolean; canEditPrice: boolean; onCancel(): void; onConfirm(r: { modifiers: SelectedModifier[]; notes: string[]; quantity: number; basePrice: number | null }): void }`. `basePrice` null quando non toccato.
  - `ComposeDialog` = Dialog grande attorno a `ComposeForm`.

UI (dallo spec): sezione "Nel piatto" (bottoni accesi, tocco = togli, barrato rosso), sezione "Aggiungi" (suggeriti meno quelli del piatto, tocco = aggiungi verde; aggiunti da ricerca compaiono qui accesi), ricerca dispensa (riusa ranking di `addablePantry`), note rapide, stepper quantità (solo nuova riga), riga per riga extra ("scambio" / "+€0,50" / "+€1,50" da `composeCharges`), totale, Annulla/Conferma. Bottoni ≥ 44px. Ricerca non prende il focus all'apertura.

- [ ] **Step 1: Hook tap** — `handleAdd`: dopo il controllo `hasTarget` (Review Focus 1), se `item.id in variationData.compose` → apri `ComposeDialog` invece di `addItem`; Conferma → `addComposedLine(...)`; se `basePrice != null` → `setLinePrice` sulla nuova riga.
- [ ] **Step 2: Hook matita** — riga pending con `compose` → `ComposeDialog` precompilato (`showQuantity=false`), Conferma aggiorna modificatori/note/prezzo della riga (stesse azioni store usate oggi da `VariationDialog.onConfirm`). Righe inviate: invariato.
- [ ] **Step 3: i18n** — chiavi `compose.*` (titoli sezioni, "scambio", "Extra", "Conferma", "Annulla", placeholder ricerca, aria) in `it` + `en`.
- [ ] **Step 4: Verify on :3001** (`./rms` già attivo, altrimenti avviarlo; mai :3000):
  - Nessun tavolo scelto, tocco Insalatona base → toast, nessun form.
  - Tavolo scelto, tocco → form si apre; Annulla → nessuna riga.
  - − carote + tonno + uova → totale form €10,50, riga conto €10,50; Conferma di nuovo stesso piatto senza modifiche → seconda riga €9,00.
  - Matita sulla prima → form precompilato.
  - Invia → Task 3 Step 6 query. Comanda (fake printer) stampa `+ TONNO`, `+ UOVA`, `- CAROTE`; CASSA `(+€1,50)` solo sull'aggiunta pagata.
  - Pizza: tocco aggiunge riga diretta come prima; matita apre `VariationDialog` come prima.
  - Screenshot.
- [ ] **Step 5: Commit** (explicit paths).

---

### Task 6: Telefono (varianti A, B, C)

**Files:**
- Create: `src/mobile/components/compose-screen.tsx`
- Modify: `src/mobile/components/order-screen.tsx`, `src/mobile/variants/b/order/index.tsx`, `src/mobile/variants/c/index.tsx` (tocco); matita/“Ingredienti” in `src/mobile/components/ticket-lines.tsx`, `src/mobile/variants/b/order/ticket-lines.tsx` (+ dove la variante C apre `variation-screen`)

**Interfaces:**
- Consumes: `ComposeForm` (Task 5), store/data (Task 4), `useKeyboardInset`.
- Produces: `ComposeScreen` = guscio a schermo intero, stesse props di `ComposeDialog` + `open`.

- [ ] **Step 1:** Stesso aggancio di Task 5 Step 1–2 nei tre tocchi e nelle linee telefono; stesso controllo target prima di aprire.
- [ ] **Step 2: Verify** a 375px su :3001 per A, B, C: tocco apre schermo intero, tastiera non copre la ricerca, Conferma/Annulla come POS, totale €10,50 nello scenario di Task 5. Screenshot per variante.
- [ ] **Step 3: Commit** (explicit paths).

---

### Task 7: Impostazioni → Menu

**Files:**
- Modify: `src/components/settings/menu-manager.tsx`, `src/lib/settings-api.ts`, `src/lib/i18n/dictionaries.ts`
- Create (se `menu-manager.tsx` cresce troppo): `src/components/settings/compose-ingredients-editor.tsx`

**Interfaces:**
- Produces in `settings-api.ts`:
  - `fetchSuggestedIngredients(menuItemId: string): Promise<VariationOption[]>`
  - `saveSuggestedIngredients(menuItemId: string, ingredientIds: string[]): Promise<void>` (sostituisce tutto, `sort_order` = indice)
  - `updateMenuItem` / tipo campi esteso con `compose_on_open`
  - `RestaurantSettings` esteso con le 3 colonne; salvataggio via la funzione esistente di update settings.

- [ ] **Step 1:** Nel form del piatto: switch "Composizione (apre il form al tocco)"; accenderlo accende anche `allows_variations`. Se acceso: editor suggeriti (ricerca dispensa, aggiungi, togli, riordina su/giù).
- [ ] **Step 2:** Sezione regole (dove stanno gli altri importi del menu): 3 campi euro; validazione client `swapSurcharge <= addPrice`, tutti ≥ 0 (il DB lo impone comunque).
- [ ] **Step 3: Verify on :3001:** accendi su "Insalata di pollo" → tocco apre form; spegni → torna normale (poi lascia spento: seed lo vuole spento). Cambia addPrice a 2 → nuovo form mostra +€2,00; rimetti 1,50.
- [ ] **Step 4: Commit** (explicit paths).

---

### Task 8: Statistiche

**Files:**
- Modify: `src/lib/analytics/aggregate.ts` (`modifierStats`), la query analytics che carica `order_items` (aggiungere `pricing_rule`), tipo `AnalyticsOrder`
- Test: test esistente di aggregate se c'è, altrimenti `src/lib/analytics/modifier-stats.test.ts`

**Interfaces:**
- Consumes: `order_items.pricing_rule` (Task 2), `price_adjustment` reale per righe compose (Task 3).

- [ ] **Step 1: Failing test:** ordine con riga compose (`pricing_rule 'compose'`, quantity 2, modificatori: − carote 0, + tonno 0, + uova 1.5) → `chargedRevenue` di `+ uova` = 3.00, `+ tonno` = 0, nessun log2 applicato. Riga standard: risultato invariato rispetto a oggi.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement:** in `modifierStats`, per `pricing_rule === 'compose'` usa `price_adjustment` salvato (in cents) invece di `addedIngredientsCharges`.
- [ ] **Step 4: Run** `npx vitest run` + `npx tsc --noEmit` + `npm run lint` — PASS.
- [ ] **Step 5: Commit** (explicit paths).

---

## Fine

- [ ] `npx vitest run`, `npx tsc --noEmit`, `npm run lint` tutti verdi.
- [ ] Deploy in produzione **non** fa parte del piano: lo decide l'utente. Dopo il deploy, staff accende "Insalatona base" e sceglie i suggeriti in Impostazioni → Menu.
