# Comande compatte Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Comande (cucina, pizzeria, bar) più corte: righe uguali raggruppate, prima i piatti non variati; pizze/bruschette/Insalatona base su una riga "testa + ingredienti" sotto un titolo di sezione.

**Architecture:** Tutto puro, senza I/O. `route-order.ts` costruisce le righe (riga compatta per pizza/bruschetta/insalatona, raggruppamento, ordine, sezione); `layout.ts` stampa titolo di sezione e riga compatta con a capo allineato. Nessuna migrazione, nessun cambio a template o UI.

**Tech Stack:** TypeScript, Next 14, vitest (`npm test`).

**Spec:** `docs/superpowers/specs/2026-12-18-comande-compatte-design.md`

## Global Constraints

- Conto e pre-conto (`cassaLines`, `buildCassaPayload`) invariati.
- `/kitchen` invariato.
- Regole testa pizza di `pizzaLine` (BASE / `* BIANCA *` / `* ROSSA *`, testa cambiata da rimozione) invariate.
- Insalata: solo il piatto con nome `insalatona base` (confronto trim + minuscole); testa `INSALATA`; elenca **tutti** gli ingredienti (misticanza compresa), ordine ricetta, aggiunte in fondo.
- Titoli sezione esatti: `PIZZE`, `BRUSCHETTE`, `INSALATE`.
- Nessuna riga vuota tra righe compatte (ignora `gapLines` per loro).
- Checkout condiviso: `route-order.ts`, `route-order.test.ts`, `layout.ts`, `template.ts` hanno modifiche non salvate di un'altra sessione (stile condizionale, testa-da-rimozione). Non revertirle. Commit: solo i propri hunk (tecnica in memoria `shared-checkout-staging`: indice costruito da blob HEAD + propri hunk), mai `git add` del file intero senza averlo concordato con l'utente.
- Verifica solo su dev :3001 con stampante finta, mai :3000.

## Review Focus

- Pizza con frazione `(1/2)` da conto diviso e pizza intera uguale: restano righe distinte (chiave include il nome con frazione).
- Righe con quantità > 1 già in partenza: il raggruppamento somma le quantità, non conta le righe.
- Testa lunga / ingredienti più lunghi della riga a larghezza 2 (24 colonne): a capo allineato senza superare `cols`; se testa+indent ≥ cols, a capo con rientro 3.
- Comanda solo-bar (nessuna sezione): stessa resa di oggi salvo raggruppamento/ordine.
- "Altri piatti" (others) raggruppati per stazione, senza sezioni né ingredienti.

---

### Task 1: Riga compatta (pizza/bruschetta/insalatona) con sezione

**Files:**
- Modify: `src/lib/printing/types.ts` (TicketLine, ProductionTicket.lines Pick)
- Modify: `src/lib/printing/route-order.ts`
- Test: `src/lib/printing/route-order.test.ts` (nuovo `describe("compact slip lines")`)

**Interfaces:**
- Produces: `TicketLine.section?: "PIZZE" | "BRUSCHETTE" | "INSALATE"` sostituisce `tag` (rimuovere `tag` da TicketLine e dal Pick di ProductionTicket). Riga con `section` = riga compatta: `name` = testa (con eventuale ` (1/N)`), `ingredients` = resto, `modifiers` = righe NO + note.
- Produces: `export function compactLine(item: RoutableItem): { name: string; ingredients: string[]; modifiers: string[]; section: "PIZZE" | "BRUSCHETTE" | "INSALATE" } | null` — delega a `pizzaLine` (che ora restituisce `section` al posto di `tag`) o alla nuova logica insalata.

- [ ] **Step 1: Test che falliscono**
  - Aggiornare il test esistente "pizza and bruschetta slip lines carry their tag": ora `pizzaLine(...)?.section` è `"PIZZE"` / `"BRUSCHETTE"`.
  - `insalatona: head INSALATA, all ingredients in recipe order, additions last` — item `dishName: "Insalatona base"`, `category: "Piatti Freddi"`, recipe `[carote, mais, misticanza, pomodoro, radicchio, tonno]`, modifiers `[rimozione mais, aggiunta mozzarella]`, notes `"senza sale"` → `{ name: "INSALATA", ingredients: ["carote","misticanza","pomodoro","radicchio","tonno","mozzarella"], modifiers: ["senza sale"], section: "INSALATE" }`.
  - `insalatona: unmatched removal still prints NO` — rimozione `olive` (non in ricetta) → `modifiers` contiene `"NO olive"`.
  - `only Insalatona base` — `dishName: "Insalata di pollo"` con ricetta → `compactLine` è `null`.
  - `insalatona fraction` — `fractionOf: 2` → `name: "INSALATA (1/2)"`.

- [ ] **Step 2:** `npx vitest run src/lib/printing/route-order.test.ts` → FAIL (`compactLine` non esiste, `section` undefined).

- [ ] **Step 3: Implementare** in `route-order.ts`: `pizzaLine` restituisce `section` (`bruschette` → `"BRUSCHETTE"`, altrimenti `"PIZZE"`) invece di `tag`; nuova `compactLine`. Logica insalata: ricetta deduplicata come in `pizzaLine`, togli rimossi (per `ingredient_id` o nome normalizzato), poi aggiunte; rimozioni che non toccano la ricetta → `NO <nome>`; poi `parseModifiers(notes)`. Rimuovere `tag` dal rendering in `layout.ts` (riga 256-260) così compila; la resa nuova arriva nel Task 3.

- [ ] **Step 4:** `npx vitest run src/lib/printing` → PASS. `npx tsc --noEmit` → nessun errore nuovo.

- [ ] **Step 5: Commit** (solo propri hunk) `feat(stampa): riga compatta pizza/bruschetta/insalatona con sezione`.

### Task 2: Raggruppamento e ordine sulle comande

**Files:**
- Modify: `src/lib/printing/route-order.ts` (`buildProductionPayloads`)
- Test: `src/lib/printing/route-order.test.ts` (nuovo `describe("slip grouping and order")`)

**Interfaces:**
- Consumes: `compactLine` (Task 1).
- Produces: `export function slipLines(items: RoutableItem[], opts?: { plain?: boolean }): ProductionTicket["lines"]` — `buildProductionPayloads` la usa per `lines` e, per ogni altra stazione, con `{ plain: true }` (salta `compactLine`: solo nome + modifiers) per `others[].lines`.

Regole (algoritmo non determinato dai test, quindi fissato qui):
1. Ogni item → riga: `compactLine(item)` se non null, altrimenti `{ quantity, name, modifiers: itemModifiers(i, modifierLabel) }`. `varied` = `item.modifiers.length > 0 || parseModifiers(item.notes).length > 0`.
2. Chiave = `section | name | ingredients.join("\u0001") | modifiers.join("\u0001")`. Stessa chiave → una riga, `quantity` sommata, posizione = prima occorrenza. `varied` della riga unita = `varied` della prima (righe con stessa chiave e varied diverso: es. aggiunta salsiccia vs piatto con salsiccia → unite, contano come non variate se almeno una non lo è).
3. Ordine: prima le righe senza sezione, poi `PIZZE`, `BRUSCHETTE`, `INSALATE`. Dentro ogni gruppo: non variate poi variate; dentro ciascuna, rango testa (`BASE`/`INSALATA` 0, `* BIANCA *` 1, `* ROSSA *` 2, altro 3; il confronto ignora il suffisso ` (1/N)`); a parità, ordine di prima occorrenza (sort stabile).

- [ ] **Step 1: Test che falliscono** (tramite `buildProductionPayloads` con una stampante `CUCINA`):
  - `same dish, same variations → one row, quantities summed` — 2× `Tagliata` q1 + 1× `Tagliata` q2 → una riga q4.
  - `different note stays apart` — `Tagliata` e `Tagliata` con notes `"no rucola"` → 2 righe, quella con nota per seconda.
  - `plain first, then varied` — ordine input: varied A, plain B → output B, A.
  - `pizza grouped by result` — `Base, salsiccia` (ricetta pomodoro, mozzarella, salsiccia) + `Margherita` (pomodoro, mozzarella) con aggiunta `salsiccia` → una riga q2 `BASE` `["salsiccia"]`.
  - `pizza head order within plain/varied` — ROSSA, BASE, BIANCA non variate → BASE, BIANCA, ROSSA.
  - `sections after plain dishes, PIZZE before BRUSCHETTE before INSALATE` — mix su una stampante → sezioni nell'ordine dato, righe senza sezione prima.
  - `fraction stays apart` — pizza `fractionOf: 2` e stessa pizza intera → 2 righe.
  - `others grouped` — due stazioni CUCINA; la seconda ha 2× `Tagliata` → `others[0].lines` ha una riga q2.

- [ ] **Step 2:** `npx vitest run src/lib/printing/route-order.test.ts` → FAIL.

- [ ] **Step 3: Implementare** `slipLines` e usarla in `buildProductionPayloads`: `lines: slipLines(group)`, `others[].lines: slipLines(g, { plain: true })` (sostituisce `plainLine`).

- [ ] **Step 4:** `npx vitest run src/lib/printing` → PASS (aggiornare eventuali test esistenti che dipendevano dall'ordine di input, motivando nel commit).

- [ ] **Step 5: Commit** (solo propri hunk) `feat(stampa): comande raggruppate, prima i piatti senza variazioni`.

### Task 3: Resa compatta in layout

**Files:**
- Modify: `src/lib/printing/layout.ts` (`layoutItems`)
- Test: `src/lib/printing/layout-compact.test.ts` (nuovo; `layout.test.ts` è dell'altra sessione)

**Interfaces:**
- Consumes: `TicketLine.section` (Task 1), ordine righe (Task 2).

Resa:
- Quando `line.section` differisce dalla riga precedente (anche da `undefined`) → riga titolo con il nome sezione, stile del blocco in grassetto.
- Riga compatta: `head = \`${quantity}x ${name}\`` (maiuscolo se `block.uppercase`), paddata alla testa più lunga della stessa sezione nel ticket, + 1 spazio; poi `ingredients.join(", ")` (maiuscolo se `block.uppercase`) con a capo per parole a `cols - indent`, continuazioni rientrate di `indent = head.length + 1`. Se `indent >= cols - 8` → testa da sola, ingredienti sotto con rientro 3. Riga compatta senza ingredienti → solo testa.
- Modifiers sotto, rientrati di `indent`, con le regole attuali (`modifierUppercase`, `modifierAsterisks`, `modifierBold`).
- Nessun `b.blank(gapLines)` dopo righe compatte. Righe senza sezione: resa attuale invariata.

- [ ] **Step 1: Test che falliscono** — `layoutTicket(standardTemplate("COMANDA"), ticket CUCINA con righe date, company, "80mm").lines.map(l => l.text)`:
  - `section title once, compact rows` — 3 righe PIZZE → testi: `"PIZZE"`, `"3X BASE     SALSICCIA, FRIARIELLI"`-style (asserire: un solo `PIZZE`, ogni pizza su una riga che inizia con `${q}X `, nessuna riga vuota tra loro).
  - `wrap aligned under ingredients` — ingredienti lunghi → seconda riga inizia con `indent` spazi e nessuna riga supera `cols`.
  - `note under compact row` — modifiers `["ben cotta"]` → riga `* BEN COTTA *` con rientro `indent`.
  - `plain lines unchanged` — riga senza sezione rende come prima (`" 2 TAGLIATA"`).
  (Adattare maiuscolo/asterischi a quanto fa `standardTemplate("COMANDA")`; leggerlo prima.)

- [ ] **Step 2:** `npx vitest run src/lib/printing/layout-compact.test.ts` → FAIL.

- [ ] **Step 3: Implementare** in `layoutItems`.

- [ ] **Step 4:** `npx vitest run src/lib/printing` e `npx tsc --noEmit` → PASS.

- [ ] **Step 5: Verifica su dev** — `./rms` (:3001) già in esecuzione o avviato dall'utente; stampante finta (ricetta in memoria `print-queue` / `printing-engine-phases`); ordine di prova su un tavolo con 6 pizze miste (2 uguali, una variata, una bianca, una con nota), una bruschetta, una Insalatona base variata, 2 Tagliate uguali. Controllare il biglietto ricevuto e l'anteprima in Impostazioni → Modelli di stampa. Mai :3000.

- [ ] **Step 6: Commit** (solo propri hunk) `feat(stampa): resa compatta pizze/insalate sulla comanda`.
