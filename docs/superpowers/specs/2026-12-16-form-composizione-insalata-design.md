# Form composizione (insalate) — design

Data: 2026-12-16 · Stato: bozza da approvare (builder check fatto)

## Intento

Piatti come l'insalata non hanno ingredienti decisi a priori: il cliente li
sceglie al momento. Oggi il tocco sul piatto mette la riga sul conto a prezzo
base e gli ingredienti si cambiano solo dopo, dalla matita, con l'editor
Togli/Aggiungi dove le aggiunte si trovano **solo cercando**. Per un piatto
composto da zero è lento. Vogliamo che toccando "Insalata" si apra subito un
form semplice dove aggiungere/togliere ingredienti con un tocco, con una
regola di prezzo propria.

## Obiettivi

- Flag per piatto: "Composizione" (nome UI). Piatto col flag → tocco nel
  menu apre subito il form, la riga va sul conto solo alla conferma.
- Form dedicato, condiviso tra POS (desktop) e telefono (varianti A, B, C).
- Regola di prezzo dedicata, solo per i piatti col flag (sotto).
- Lista "ingredienti suggeriti" configurabile per piatto, mostrata come
  bottoni grandi.

## Non-obiettivi

- Editor attuale (`VariationDialog`, `variation-screen`, `variation-sheet`)
  e regola prezzi pizze (log2 + scambio + floor 10c): **invariati**.
- Menu cliente QR: invariato in questa fase (vedi Aperti).
- Righe già inviate in cucina: non si ricompongono (come oggi: solo
  `PriceEditDialog` per il prezzo).

## Anti-obiettivi

- Qualsiasi cambio di prezzo o comportamento su piatti senza flag.
- Prezzo di un piatto composto **sotto** il prezzo del piatto.
- Righe sul conto create solo aprendo il form (Annulla = nessuna riga).

## Regola di prezzo (decisa dall'utente)

`prezzo unitario = prezzo piatto + extra`, extra ≥ 0, mai sconto.

- Ogni ingrediente aggiunto: **+€1,50 fisso** (non il listino).
- Un tolto + un aggiunto = **scambio, €0**.
- Scambio in cui l'aggiunto costa (listino `ingredients.price`) **più di €1
  sopra** il tolto: **+€0,50**. Differenza esattamente €1,00 → €0.
- Solo tolti: prezzo invariato.
- Niente sconto progressivo, niente floor 10c (gli importi sono già multipli
  di 10c).

Scelte mie (marcate, correggibili):
- La differenza conta solo se l'aggiunto è più caro del tolto.
- Abbinamento tolti↔aggiunti che fa pagare meno il cliente: si abbinano
  prima le coppie con differenza ≤ €1 (gratis), poi le altre (+€0,50).
  Aggiunti non abbinati = €1,50 ciascuno. Tolti non abbinati = persi.
  Abbinamento ottimo = massimizzare il numero di aggiunte abbinate, poi il
  numero di coppie gratis (n piccolo, si può fare greedy con verifica
  brute-force nei test).
- Importi €1,50 / €0,50 / soglia €1,00 in `restaurant_settings`
  (`compose_add_price`, `compose_swap_surcharge`, `compose_swap_threshold`),
  modificabili in Impostazioni → Menu, default questi.

Esempi (Insalatona €9; listino carote 1,00, tonno 1,50, radicchio 2,00):

| Variazione | Prezzo |
|---|---|
| + tonno + uova | 12,00 |
| − carote + tonno (diff 0,50) | 9,00 |
| − carote + ingrediente da 2,50 (diff 1,50) | 9,50 |
| − carote + radicchio (diff 1,00) | 9,00 |
| − carote − mais + tonno | 9,00 |
| − carote + tonno + uova | 10,50 |
| − carote | 9,00 |

## Modello dati

Migration nuova (+ blocco equivalente in fondo a `supabase/seed.sql`, perché
il reseed annulla i dati messi solo in migration):

- `menu_items.compose_on_open boolean not null default false`.
- Tabella `menu_item_suggested_ingredients (menu_item_id, ingredient_id,
  sort_order)` PK (menu_item_id, ingredient_id), FK cascade, RLS come
  `menu_item_ingredients`.
- `restaurant_settings`: le 3 colonne numeric sopra con default.
- Seed (solo dev): flag on + `allows_variations = true` **solo per
  "Insalatona base"** (codice 163). "Insalata di pollo" resta piatto normale
  (decisione utente).
- Produzione: la migration aggiunge **solo** colonne/tabella, nessun dato.
  Lo staff accende "Insalatona base" e sceglie i suggeriti a mano in
  Impostazioni → Menu (decisione utente).
- `order_item_modifiers` invariata: tolti `is_removal=true`, `price_adjustment
  = 0`; aggiunti `price_adjustment` = quanto effettivamente addebitato per
  quell'aggiunta (1,50 / 0,50 / 0). Così CASSA stampa `(+€1,50)` giusto e
  analytics somma corretto. `order_items.unit_price` resta autoritativo.

## Prezzo nel codice

- `src/lib/money.ts`: nuova funzione pura `composeSurcharge(modifiers,
  rules)` + `composeCharges` (quota per modificatore, somma = surcharge).
  Test unitari con la tabella esempi + brute-force sull'abbinamento.
- `TicketLine` prende `pricing?: "compose"`; `lineUnitPrice` sceglie la
  regola. Tutti i punti che chiamano `lineUnitPrice` restano uguali. È solo
  anteprima: il prezzo vero lo decide il server.
- **Server autoritativo** (scelta mia): `insertOrderItems`
  (`src/lib/orders/server-ops.ts`) oggi ricalcola sempre `unit_price` con la
  regola pizze. Diventa: legge `menu_items.compose_on_open` + le 3 regole da
  `restaurant_settings` al momento dell'insert e applica `composeSurcharge`
  per i piatti col flag. Il client non manda il flag né gli importi. Così
  QR, AI e "variazione pezzi" che passano da qui prendono la regola giusta
  senza toccarli (restano senza form, fuori scope).
- **Snapshot sulla riga** (scelta mia): `order_items.pricing_rule text not
  null default 'standard'` (`'standard' | 'compose'`), scritto all'insert;
  copiato da `move_order_items` e dalle RPC che copiano righe. Analytics
  (`aggregate.ts`) per righe `compose` usa il `price_adjustment` salvato
  (già = quota reale), non ricalcola col log2. Accendere/spegnere il flag
  dopo non ri-attribuisce ordini vecchi.

## Il form

Componente nuovo condiviso `src/components/compose/compose-form.tsx` (corpo)
dentro due gusci: `Dialog` grande su POS, schermo intero su telefono (con
`useKeyboardInset` per la ricerca). Stato via le funzioni pure già esistenti
di `variation-selection.ts` (`toggleRemoval`, `toggleAddition`,
`variationsToModifiers`).

```
┌ Insalatona base                      €9,00 ┐
│ NEL PIATTO (tocco = togli)                  │
│ [carote] [mais] [misticanza] [~~tonno~~]... │
│ AGGIUNGI (tocco = aggiungi)                 │
│ [uova] [mozzarella] [olive] [pollo] [feta]  │
│ 🔍 cerca altro ingrediente…                 │
│ Note: [Senza sale] [Condita a parte] ...    │
│                                             │
│ Extra +€1,50          Totale €10,50         │
│ [Annulla]                    [Conferma]     │
└─────────────────────────────────────────────┘
```

- Bottoni grandi (≥ 44px), un tocco = acceso/spento. Tolto: barrato rosso.
  Aggiunto: verde. Toni da `variation-tabs.tsx` (`REMOVED_TONE`,
  `ADD_ICON_TONE`).
- "Aggiungi" = suggeriti del piatto; ricerca per il resto della dispensa,
  il risultato scelto compare come bottone acceso.
- Riepilogo extra live: "scambio", "+€0,50", "+€1,50".
- Quantità: stepper −/+ nel form (default 1).
- Conferma → `addItem(item, modifiers)` con notes e quantità. Annulla /
  chiudi → niente.
- Matita su una riga pending di piatto compose → riapre **questo** form
  pre-compilato (non l'editor vecchio). Prezzo base modificabile solo con
  permesso `override_price`, come oggi.
- Una riga compose non si fonde mai con un tocco successivo (ogni insalata
  è una riga).

## Punti di aggancio

- Tocco menu: `src/app/pos/page.tsx handleAdd`,
  `src/mobile/components/order-screen.tsx`, `src/mobile/variants/b/order/index.tsx`,
  `src/mobile/variants/c/index.tsx`: se `compose_on_open` → apri form invece
  di `addItem`.
- Matita: `pos/ticket-panel.tsx`, phone ticket-lines (A, B, C).
- Dati: `fetchVariationData` aggiunge `composeByItem` (flag + suggeriti) e le
  3 regole; menu item view porta `compose_on_open`.
- Impostazioni → Menu (`menu-manager.tsx`): switch "Composizione" + editor
  lista suggeriti (ricerca dispensa, aggiungi/togli, ordine) + i 3 importi.
- i18n: chiavi in `it` + `en`.

## Stampa

Nessun cambio: comanda `+ TONNO` / `- CAROTE`; CASSA `(+€x)` legge
`price_adjustment` che ora per compose è la quota reale.

## Approcci considerati

1. **Form dedicato** (scelto dall'utente): componente nuovo, editor attuale
   intatto. Più codice ma zero rischio sul flusso pizze in produzione.
2. Editor attuale in "modalità griglia": meno codice, ma l'editor ha già
   prezzo/note/permessi su 3 superfici; un flag in più rischia di rompere le
   pizze.

## Aperti / lasciato al builder

- Menu QR cliente: piatto compose ordinato da QR arriva a prezzo base senza
  form (fase dopo).
- Layout esatto, ordine bottoni, testo UI: al builder, nello stile esistente.
- Verifica: dev `./rms` :3001, mai :3000 (produzione).

## Branch

Si parte solo dopo che il lavoro non committato su `dev` (asporto con nome
opzionale, note rapide per categoria…) è committato. Poi branch nuovo
`feat/composizione-insalata` da `dev` (decisione utente).
