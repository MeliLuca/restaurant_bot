# Ordine in pausa Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** sospendere un ordine (tavolo o asporto) e riprenderlo da qualsiasi dispositivo.

**Architecture:** tabella `parked_orders` con le righe `TicketLine` in jsonb e una titolarità per dispositivo. Le regole di concorrenza stanno nel database (RPC e trigger). Un solo componente `ParkedSync` fa pausa automatica, ripresa e salvataggio; le schermate mostrano card e segnali.

**Tech Stack:** Next 14, React 18, zustand 5, Supabase (Postgres + Realtime), vitest 1.6 (ambiente node).

**Spec:** `docs/superpowers/specs/2026-12-18-ordine-in-pausa-design.md`

## Global Constraints

- Node 18. Solo sviluppo: app su `:3001`, DB `supabase/` su porte 543xx. **Mai `:3000` né il DB `rms_prod`.** Mai un secondo `next dev` se `./rms` è già in esecuzione.
- Checkout condiviso con modifiche altrui non committate (`api.ts`, `ticket-panel.tsx`, `ticket-header.tsx`, `dictionaries.ts`, `cassa/header.ts` e altri). Rileggere prima di modificare; a ogni commit mettere in stage solo i propri hunk (blob costruito da HEAD). Mai `git add -A` né `git add <file condiviso>` intero.
- Ogni testo in IT e EN. Bottone: "Pausa" / "Hold". Stato: "In attesa di invio" / "Waiting to send".
- Stile: outline arancione (`orange-500/600`), bordo tratteggiato per card e righe. Nessun quinto colore dei tavoli.
- Un ordine in pausa non compare in stampe, cucina, totali o statistiche.
- Prima di Task 1 registrare l'esito di `npx vitest run`, `npx tsc --noEmit`, `npm run lint` (l'albero ha lavoro altrui). Ovunque "pulito" significa: **nessun errore nuovo** rispetto a quella base.

## Review Focus

1. Telefono chiuso dall'app switcher dopo una ripresa: i piatti aggiunti si ritrovano (Task 3, 4).
2. Due dispositivi premono "Riprendi" insieme: uno solo vince (Task 1).
3. "Pausa" senza rete: righe intatte, errore, nessun cambio schermata (Task 4).
4. Unione di due pause sullo stesso tavolo: il coperto non raddoppia (Task 1).
5. Cambio tavolo su una destinazione che ha già un ordine in pausa: righe unite, nessun errore di unicità (Task 1).

---

### Task 1: Database

**Files:**
- Create: `supabase/migrations/20261218000000_parked_orders.sql`
- Create: `supabase/tests/parked_orders.sql`
- Modify: `src/lib/database.types.ts`

**Interfaces — Produces:**
- Tabella `parked_orders(id uuid pk, table_id uuid → tables cascade, subtable text, order_id uuid → orders cascade, lines jsonb not null, covers int, parked_by uuid, parked_at timestamptz, updated_at timestamptz, claimed_by text, claimed_name text, parked_name text, seated_by_park boolean not null default false)`. `parked_name` è il nome di chi ha messo in pausa, mostrato sulla card. Check: esattamente uno tra `table_id` e `order_id`. Indici unici: `(table_id, coalesce(subtable,''))` where `table_id is not null`; `(order_id)` where `order_id is not null`.
- `park_order(p_table uuid, p_sub text, p_order uuid, p_lines jsonb, p_covers int, p_by uuid, p_device text, p_name text, p_keep boolean) returns parked_orders`
  - prima di leggere prende `pg_advisory_xact_lock` sull'identità del target: due prime pause contemporanee non violano l'indice unico, la seconda accoda.
  - `seated_by_park = true` se la pausa ha portato il tavolo a `occupied` da un altro stato.
  - nessuna riga: inserisce; `p_keep` true → `claimed_by = p_device`, altrimenti null.
  - riga con `claimed_by = p_device`: **sostituisce** righe e coperti; claim mantenuto se `p_keep`, altrimenti null.
  - riga non mia, `p_keep` false: **accoda** le righe; scarta quelle in arrivo il cui `menuItemId` è il coperto se la riga ha già un coperto; `claimed_by = null`.
  - riga non mia, `p_keep` true: non tocca nulla, ritorna la riga com'è.
  - per i tavoli imposta `tables.status = 'occupied'`.
- `claim_parked_order(p_id uuid, p_device text, p_name text, p_force boolean) returns setof parked_orders`: riga vuota se è di un altro e `p_force` false.
- Trigger `before update of status on tables`: se `new.status <> 'occupied'` e il tavolo ha righe, `new.status := 'occupied'`.
- Trigger `after delete on parked_orders`: se `old.seated_by_park`, nessun ordine `open` e nessun'altra riga sul tavolo, `status = 'available'`. Un tavolo già occupato prima della pausa resta occupato.
- Trigger su `orders`: quando `status` passa da `open` ad altro, cancella le righe con quell'`order_id`.
- `move_order_items`: `create or replace` copiando **per intero** la versione di `20261210000000_order_items_custom_spec.sql`, più lo spostamento della riga in pausa (accodando, con la stessa regola del coperto, se la destinazione ne ha già una; claim azzerato) nei due rami `whole`, prima del `return`.
- `grant` a `anon, authenticated`; `alter publication supabase_realtime add table parked_orders`.

- [ ] **Step 1:** scrivere `supabase/tests/parked_orders.sql`: `begin; ... rollback;`, un blocco `do $$` con `assert` per ciascun caso:
  - park con `p_keep=false` → `claimed_by is null`, tavolo `occupied`;
  - `update tables set status='available'` → resta `occupied`;
  - claim device A → 1 riga; claim device B senza force → 0 righe; con force → 1 riga, `claimed_by='B'`;
  - park da device titolare con 1 riga su 2 esistenti → `jsonb_array_length(lines)=1`;
  - park da device estraneo, entrambe con coperto → 3 elementi (coperto, piatto, piatto), un solo coperto;
  - park estraneo con `p_keep=true` → righe invariate;
  - `move_order_items` intero su tavolo con riga in pausa → 1 sola riga, sulla destinazione, con le righe di entrambi;
  - cancellata la riga: tavolo prima libero → `available`; tavolo prima occupato → resta `occupied`;
  - ordine asporto a `paid` → 0 righe per quell'`order_id`.
- [ ] **Step 2:** `psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -v ON_ERROR_STOP=1 -f supabase/tests/parked_orders.sql` → FAIL `relation "parked_orders" does not exist`.
- [ ] **Step 3:** scrivere la migrazione.
- [ ] **Step 4:** `npx supabase migration up`, poi ripetere lo Step 2 → termina con `ROLLBACK`, nessun errore. (Se la history è disallineata, riparare come da nota di progetto, mai `db reset`.)
- [ ] **Step 5:** aggiungere tabella e due funzioni a `database.types.ts`; `npx tsc --noEmit` pulito.
- [ ] **Step 6:** commit `feat(pausa): tabella parked_orders e regole nel database`.

### Task 2: Ticket store

**Files:**
- Modify: `src/stores/ticket-store.ts`
- Test: `src/stores/ticket-store.test.ts`

**Interfaces — Produces:**
- `targetKey(s: TargetFields): string | null` (l'attuale `draftKey`, esportata; formati `t:<tableId>:<sub>`, `ta:<orderId>`)
- `unsentKeys(s): string[]`: chiavi `t:`/`ta:` con righe non inviate, **incluso il target corrente** (che non è in `drafts`). `ta-new:` esclusa.
- `linesFor(s, key): { lines: TicketLine[]; covers: number | null }`
- stato `claims: Record<string, string>` (key → id riga); azioni `setClaim(key, id | null)`, `dropTarget(key)` (righe, draft, `draftCovers`, claim), `restoreTarget(key, lines: TicketLine[], covers: number | null)` (rigenera i `lineId`, mette le righe **prima** di quelle locali).

- [ ] **Step 1:** test:
  - `"unsentKeys include il target corrente e gli stash"`: tavolo A con riga, `setTable(B)`, riga → `["t:A:", "t:B:"]` (ordine libero);
  - `"dropTarget svuota tutto e tornando al tavolo non riappare nulla"`: dopo `dropTarget("t:A:")`, `setTable(B)`, `setTable(A)` → `lines` `[]`, `draftCovers["t:A:"]` undefined;
  - `"restoreTarget rigenera i lineId e precede le righe locali"`: ids diversi dagli originali, ordine `[ripristinata, locale]`, `draftCovers` = 3 passando 3;
  - `"dropTarget su un target non corrente non tocca quello corrente"`.
- [ ] **Step 2:** `npx vitest run src/stores/ticket-store.test.ts` → FAIL.
- [ ] **Step 3:** implementare.
- [ ] **Step 4:** stesso comando → PASS.
- [ ] **Step 5:** commit `feat(pausa): store, stash esplicito per target`.

### Task 3: Accesso ai dati e logica

**Files:**
- Create: `src/lib/parked/rules.ts`, `src/lib/parked/rules.test.ts`, `src/lib/parked/api.ts`, `src/lib/parked/device-id.ts`, `src/stores/parked-store.ts`
- Modify: `vitest.config.*` solo se `include` non copre il nuovo test

**Interfaces — Consumes:** Task 1, Task 2. **Produces:**
- `type ParkedOrder` = riga della tabella con `lines: TicketLine[]`
- `rules.ts`: `routeTarget(pathname: string, search: string): string | null` (`/m/t/<id>/order?s=<sub>` → `t:<id>:<sub>`, `/m/ta/<id>/order` → `ta:<id>`, altrimenti null). Le sole pagine d'ordine sono queste due e `/pos` ("Ordina veloce" naviga e basta, il dialog AI e la card su misura vivono già lì); `keyOfParked(p): string`; `targetsToPark(unsent: string[], currentKey: string | null, pathname: string, search: string): string[]` (il corrente è esente solo su `/pos` o se `routeTarget` è uguale); `lostClaims(claims, rows, device, fetchStartedAt: number, lastWriteAt: Record<string, number>): string[]`: persa se la riga è di **un altro dispositivo**, oppure manca o è senza titolare in un fetch iniziato **dopo** la mia ultima scrittura; `parkedTotal(p): number`
- `api.ts`: `fetchParked()`, `parkOrder(key, lines, covers, { keep: boolean, userId, userName }): Promise<ParkedOrder>`, `claimParked(id, userName, force): Promise<ParkedOrder | null>`, `consumeParked(id): Promise<boolean>` (un solo `delete().eq("id").eq("claimed_by", device).select()`), `discardParked(id)` (se il tavolo resta senza ordini aperti e senza righe → `available`)
- `deviceId(): string` persistito in `localStorage`
- `useParkedStore`: `{ rows, loaded, fetchStartedAt, refresh() }`, hook `useParkedOrders()` con **un solo** canale Realtime condiviso (ref-count), debounce 400 ms, polling 15 s se il canale è giù, refetch su `visibilitychange`, sul modello di `use-floor-data.ts`

- [ ] **Step 1:** test:
  - `targetsToPark(["t:A:","t:B:"], "t:A:", "/pos", "")` → `["t:B:"]`; con `"/m/t/A"` → entrambe; `"/m/t/A/order"` → `["t:B:"]`; con `"/m/t/B/order"` → entrambe;
  - `routeTarget("/m/t/A/order", "?s=Gino")` → `"t:A:Gino"`; `routeTarget("/m/o/x", "")` → null;
  - `lostClaims`: altro dispositivo → persa; assente o senza titolare in un fetch **precedente** la mia scrittura → non persa; in un fetch successivo → persa; mia → non persa;
  - `parkedTotal`: 2 × (8 + 1.5) → `19`.
- [ ] **Step 2:** `npx vitest run src/lib/parked` → FAIL.
- [ ] **Step 3:** implementare i cinque file.
- [ ] **Step 4:** test PASS, `npx tsc --noEmit` pulito.
- [ ] **Step 5:** commit `feat(pausa): dati, regole e store realtime`.

### Task 4: Sincronizzazione e invio

**Files:**
- Create: `src/lib/parked/sync.ts`, `src/lib/parked/sync.test.ts`, `src/components/parked/parked-sync.tsx`, `src/hooks/use-park-actions.ts`, `src/lib/i18n/parked.ts`
- Modify: `src/app/layout.tsx` (montaggio), `src/hooks/use-order-actions.ts`, `src/lib/i18n/dictionaries.ts`, `src/lib/api.ts` (`cancelTableOrders`)
- Test: `src/lib/parked/rules.test.ts`, `sync.test.ts`

**Interfaces — Consumes:** Task 2, 3. **Produces:**
- `useParkActions(): { pause(): Promise<boolean>; resume(row: ParkedOrder, force?: boolean): Promise<boolean>; discard(row): Promise<void> }`
- `useOrderActions` espone in più `pause` e `parked: ParkedOrder | null` (riga del target corrente)

`sync.ts` contiene tutta l'orchestrazione, sopra i due store, con l'API iniettata: `createParkedSync(api): { parkLeft(keys), resume(key, force), checkpoint(keys), dropLost(keys) }`, una sola scrittura in volo per chiave. **Dopo una pausa si fa `dropTarget` solo se le righe del target sono ancora lo stesso array scritto**; altrimenti si riscrive. `parked-sync.tsx` collega solo gli effetti (usa `useSearchParams`, quindi va dentro `<Suspense>`).

Comportamento (attivo solo con utente autenticato):
- **Pausa automatica:** a ogni cambio di `pathname` o di target, per ogni chiave di `targetsToPark`: `parkOrder(keep:false)`, poi `dropTarget`. Se fallisce, righe intatte e toast.
- **Ripresa:** (a) arrivando su una pagina d'ordine del telefono, una volta, a righe caricate e **solo quando `routeTarget` coincide con la chiave dello store** (lo store segue l'URL in ritardo); (b) ovunque, quando il target corrente passa ad avere righe locali ed esiste una riga senza titolare o mia. Claim, `restoreTarget`, `setClaim`. Mai forzata.
- **Salvataggio:** finché c'è il claim, `parkOrder(keep:true)` 800 ms dopo ogni modifica; su `visibilitychange` → hidden, subito, per tutte le `unsentKeys` (crea il claim se non esiste; non unisce a righe altrui). Righe svuotate con claim → `consumeParked`.
- **Titolarità persa:** dopo ogni refetch, per `lostClaims`: `dropTarget` + toast con il nome di chi ha preso l'ordine.

In `use-order-actions.ts`:
- `send`/`checkout`: se `claims[key]`, togliere il claim dallo store e chiamare `consumeParked` **prima** di inviare. Se false: `dropTarget`, toast, ritorno `false` / `{ kind: "failed" }`. Se l'invio poi fallisce: `parkOrder(keep:true)`.
- `needsCovers` anche richiede `parkedStore.loaded && !parked`.
- `checkout`/`handleSplitOrderClosed`: se il tavolo ha righe in pausa, l'esito è `"paid"`, mai `"table-freed"`.

`cancelTableOrders`: cancellare le righe del tavolo prima di `updateTableStatus`.

Testi (`parked.ts`, IT / EN): `button` "Pausa"/"Hold", `waiting` "In attesa di invio"/"Waiting to send", `resume` "Riprendi"/"Resume", `takeOver` "Prendi in mano"/"Take over", `editingBy` "In modifica da {name}"/"Being edited by {name}", `discard` "Elimina"/"Delete", `counter` "{count} in attesa"/"{count} waiting", `discardConfirm` "Eliminare l'ordine in attesa?"/"Delete the waiting order?", `takeOverConfirm` "Lo sta modificando {name}. Prenderlo in mano?"/"{name} is editing it. Take over?", `taken` "Ordine preso da {name}"/"Order taken over by {name}", `saveFailed` "Pausa non riuscita"/"Could not hold the order", `notSent` "Non inviato: l'ordine è di un altro dispositivo"/"Not sent: another device holds this order", `payTitle` "C'è un ordine in attesa di invio"/"There is an order waiting to send", `payKeeps` "Resta in attesa sul tavolo."/"It stays waiting on the table.", `payDiscards` "Pagando, i piatti in attesa vengono eliminati."/"Paying discards the waiting dishes.", `payAnyway` "Paga comunque"/"Pay anyway", `cancel` "Annulla"/"Cancel", `deleteAlso` "Elimina anche l'ordine in attesa."/"Also deletes the waiting order.", `keepsTable` "Il tavolo ha un ordine in attesa: non si può liberare."/"The table has a waiting order and cannot be freed."

- [ ] **Step 1:** test in `sync.test.ts` con API finta: pausa che fallisce → righe e claim intatti; righe cambiate durante la pausa → non scartate e riscritte; `checkpoint` → crea il claim; refetch vecchio → nessun `dropTarget`.
  Test in `rules.test.ts`: `shouldResume({ row, device, hasLocalLines, arrivedOnPhoneOrder })` → true per arrivo su riga libera; true per righe locali su riga mia; false per riga di altri; false senza righe e senza arrivo.
- [ ] **Step 2:** FAIL, poi aggiungere `shouldResume` in `rules.ts`, PASS.
- [ ] **Step 3:** implementare `sync.ts` fino a test PASS, poi componente, hook e modifiche.
- [ ] **Step 4:** `npx vitest run` e `npx tsc --noEmit` puliti.
- [ ] **Step 5:** commit `feat(pausa): pausa automatica, ripresa e invio protetto`.

### Task 5: Bottone, card e avvisi sul telefono

**Files:**
- Create: `src/components/parked/pause-button.tsx`, `src/components/parked/parked-card.tsx`
- Modify: `src/mobile/components/ticket-lines.tsx` (varianti A e C), `src/mobile/variants/b/order/ticket-lines.tsx`, `order-screen.tsx`, `variants/b/order/index.tsx`, `variants/c/index.tsx`, `table-detail.tsx`, `bill-view.tsx`, `variants/b/bill/index.tsx`, `pay-screen.tsx`, `table-actions-sheet.tsx`, `cleanup-sheet.tsx`, `move-screen.tsx` (tutti sotto `src/mobile/`)

**Interfaces — Produces:**
- `<PauseButton onClick disabled className />`
- `<ParkedCard row label onResume onDiscard busy />`: titolo "In attesa di invio", chi e ora, righe con variazioni e note, totale `parkedTotal`; se di altro dispositivo "In modifica da" e "Prendi in mano" con conferma.

Regole:
- Pausa attiva solo con righe non inviate; non chiama `uiTest.finish`.
- Dopo Pausa riuscita: telefono → `mRoutes.table(id)`; desktop → `/floor-plan?tavolo=<id>`, e la pagina Sala apre il dialog di quel tavolo e pulisce il parametro.
- Riprendi: telefono → `mRoutes.order(tableId, subtable)`; desktop → `/pos` con tavolo e sottoconto selezionati.
- La card sta **accanto** al conto, mai al suo posto, e fuori dai totali.
- Sottoconti che esistono solo in pausa: elencati in `SplitPicker`, dettaglio tavolo e dialog.
- Pagamento/divisione con riga in pausa: dialog "Annulla" / "Paga comunque".
- Conferma "Elimina ordini tavolo": dice che elimina anche l'ordine in pausa. Il dialog in Sala mostra la card anche senza ordini aperti e non offre di liberare il tavolo.

- Con riga in pausa i cambi di stato a mano sono disattivati (testo `keepsTable`) e le richieste sporco/libero non compaiono: il database li ignorerebbe e il toast di successo mentirebbe.

- [ ] **Step 1:** implementare.
- [ ] **Step 2:** `npx vitest run`, `npx tsc --noEmit`, `npm run lint` puliti.
- [ ] **Step 3:** su `:3001`, viewport 375×812: pausa da tutte e tre le varianti; conto leggibile; riprendi e invia. Screenshot.
- [ ] **Step 4:** commit `feat(pausa): pausa e card sul telefono`.

### Task 5b: Cassa e Sala desktop

**Files:**
- Modify: `src/components/pos/ticket-footer.tsx`, `ticket-panel.tsx`, `ticket-lines.tsx`, `split-picker.tsx`, `src/components/floor-plan/table-actions-dialog.tsx`, `src/app/floor-plan/page.tsx`

**Interfaces — Consumes:** `PauseButton`, `ParkedCard` (Task 5), `useParkActions` (Task 4). Valgono le regole di Task 5, compresi cambi di stato e sporco/libero.

- [ ] **Step 1:** implementare.
- [ ] **Step 2:** `npx vitest run`, `npx tsc --noEmit`, `npm run lint` puliti.
- [ ] **Step 3:** su `:3001`: pausa dalla cassa → dialog in Sala; conto inviato leggibile; riprendi e invia. Screenshot.
- [ ] **Step 4:** commit `feat(pausa): pausa e card in cassa e Sala`.

### Task 6: Asporto

**Files:**
- Modify: `src/components/takeaway/takeaway-board.tsx`, `src/mobile/components/takeaway-list.tsx`, `src/components/pos/takeaway-picker.tsx`, `src/mobile/components/takeaway-order-screen.tsx`

**Interfaces — Consumes:** Task 4, 5.

- Riga in pausa: `border-2 border-dashed border-orange-500`, nome o `#numero` in arancione, scritta "In attesa di invio".
- Pausa: telefono → `mRoutes.takeaway()`; desktop → `/asporto`.
- Pagamento con riga in pausa: avviso che "Paga comunque" **scarta** i piatti in attesa.
- La card in attesa compare anche nel conto e nel ticket dell'asporto.

- [ ] **Step 1:** implementare.
- [ ] **Step 2:** `npx tsc --noEmit`, `npm run lint` puliti.
- [ ] **Step 3:** su `:3001`: pausa di un asporto con e senza nome, segnale nelle tre viste, ripresa, invio.
- [ ] **Step 4:** commit `feat(pausa): asporto in attesa di invio`.

### Task 7: Sala

**Files:**
- Create: `src/components/parked/parked-counter.tsx`
- Modify: `src/components/floor-map/floor-map-view.tsx`, `src/components/floor-plan/floor-canvas.tsx`, `table-card.tsx`, `src/mobile/components/table-list.tsx`, `src/app/floor-plan/page.tsx`

**Interfaces — Produces:** `FloorMapView` e `FloorCanvas` accettano `parked?: Set<string>` (table id), passato come `paidOnline`. `<ParkedCounter />` legge `useParkedOrders()`.

- Mappa: cerchio `r=8` in `(x, y+h)` (basso sinistra), `fill-orange-500` con contorno `stroke-background` di 2, icona pausa bianca, dritta con `upright`; `aria-label` del tavolo include "In attesa di invio".
- Griglia desktop e telefono: stesso badge in basso a sinistra della card.
- Contatore nascosto se zero; elenco di tavoli (`T12`, `T12/Gino`) e asporti; il tocco apre il dettaglio/dialog del tavolo o l'asporto.

- [ ] **Step 1:** implementare.
- [ ] **Step 2:** `npx tsc --noEmit`, `npm run lint` puliti.
- [ ] **Step 3:** su `:3001`: badge leggibile su tavolo giallo, rosso e con sfondo scuro; contatore in desktop e telefono. Screenshot.
- [ ] **Step 4:** commit `feat(pausa): segnali in Sala`.

### Task 8: Prova a due dispositivi

- [ ] **Step 1:** due schede su `:3001` con contesti `localStorage` distinti (es. `localhost` e `127.0.0.1`), stampante finta che risponde a `DLE EOT`.
- [ ] **Step 2:** verificare: pausa su A → B vede badge e card entro 2 s; B riprende → A vede "In modifica da"; A prende in mano → B scarta con avviso; invio → una sola comanda; scheda chiusa dopo ripresa e aggiunta → il piatto c'è ancora; A offline su Pausa → righe intatte; pagamento tavolo con riga in pausa → tavolo resta occupato; cambio tavolo → la riga segue.
- [ ] **Step 3:** correggere ciò che fallisce, poi `npx vitest run`, `npx tsc --noEmit`, `npm run lint`.
- [ ] **Step 4:** commit delle correzioni.
