# Suggeritore variazioni nella ricerca — design

Data: 2026-12-07 · Stato: in attesa di approvazione

## Perché

Dal telefono (e dalla cassa) il cameriere deve poter fare ordini su misura in
fretta. Molti piatti hanno tante variazioni possibili: sceglierle una per una
dal foglio variazioni è lento. L'idea: scrivo nella **ricerca normale del menu**
gli ingredienti di un piatto che non c'è ("burrata crudo pistacchio") e mi
compare **già pronta una proposta**: un piatto del menu + le variazioni giuste,
con il prezzo calcolato dalle regole della casa. Un tocco e la riga è nel conto.

## Obiettivi

- Una **sola proposta** nella ricerca, sopra i risultati normali.
- Funziona per **tutti gli elementi del menu** che hanno ingredienti, non solo
  le pizze.
- Istantanea mentre si scrive, **anche senza AI e con rete lenta**: calcolo
  sul dispositivo, con i dati del menu già caricati.
- Stessa regola di scelta e stessi prezzi dell'ordine scritto con l'AI
  ("Scrivi l'ordine"): una sola logica condivisa.

## Non obiettivi

- Capire frasi libere ("quella col crudo ma senza pomodoro", dialetto,
  correzioni "anzi"): resta compito dell'ordine scritto con l'AI.
- Liste di alternative tra cui scegliere.
- Modello AI sul telefono.

## Anti-obiettivi (fallimento anche se "funziona")

- Proposte che in cucina diventano tante righe "senza/con" solo per
  risparmiare: la cucina deve leggere poche righe.
- Prezzi incoerenti (un piatto ricco che costa poco perché costruito su una
  base povera piena di "senza").
- Prezzi inventati: ogni importo viene da listino/dispensa e da `lib/money.ts`.

## Regola di scelta del piatto base (decisa dall'utente)

Tra i piatti candidati, vince:

1. **Meno righe di variazione** (ogni ingrediente tolto o aggiunto = una riga
   in cucina).
2. A parità: **il prezzo che si sposta meno** dal prezzo base del piatto
   (|prezzo finale − prezzo base| minimo) — il piatto i cui ingredienti valgono
   quanto quelli chiesti: prezzo coerente.
3. A parità: **il più costoso** (si deve guadagnare).

**Riga "Fuori menù"** (decisa dall'utente): solo quando nessun piatto è
abbastanza simile — somiglianza del migliore sotto la soglia già esistente
(`ai_settings.custom_dish_min_overlap`). Il nome è libero ("Pizza con burrata,
crudo e pistacchio"), il prezzo resta quello calcolato sul piatto migliore
(coerente). Nessun limite sul numero di righe di variazione.

## Approcci considerati

1. **Calcolo sul dispositivo, dentro la ricerca del menu — scelto.**
   Le funzioni pure di `src/lib/ai/order/custom-dish.ts` (riconoscimento
   ingredienti, confronto piatti, prezzo con variazioni) diventano una libreria
   condivisa usata sia dalla ricerca (client) sia dall'ordine scritto con l'AI
   (server). Istantaneo, indipendente da AI e rete.
2. Ricerca che chiama il server (`/api/ai/order/price`) — scartato: attesa di
   rete a ogni lettera, si ferma se il server/AI ha problemi.
3. Solo nella finestra AI adattata al telefono — scartato: più tocchi,
   dipende dal modello, non è "nella ricerca".

## Come funziona oggi (punto di partenza)

- `proposeCustomDish` (`src/lib/ai/order/custom-dish.ts`) prende il piatto
  **più simile** (Jaccard sugli id ingredienti, poi numero ingredienti, poi il
  **più economico**) e calcola la variazione con `variationFor` →
  `unitPriceWithModifiers` (credito di scambio, riduzione log2, minimo 10c).
  Base implicita pomodoro+mozzarella solo per le categorie a codice
  (pizze/bruschette).
- I dati lato server arrivano da `loadOrderData` (`data.ts`), che legge anche
  gli ingredienti dei piatti **senza** variazioni. Il client ha invece
  `useMenuData().variations` (`pantry`, `byItem` = solo piatti con variazioni,
  `quickNotes`).
- Ricerca: `useMenuSearch` + `MenuSearchBar`, usati da `src/app/pos/page.tsx`
  e dal telefono `src/mobile/components/order-screen.tsx`.
- "Fuori menù": riga sul segnaposto nascosto della categoria
  (`ensureCustomItem`, `placeholder.ts`) con `custom_name`; oggi creato via
  `/api/ai/order/custom-item`, che passa dal guard AI.

## Design

### Libreria condivisa

- Spostare in un modulo neutro (proposta: `src/lib/custom-dish/`, nessun
  import da `@/lib/ai/*` né da codice SERVER ONLY) le parti pure:
  `askedIngredients`, `overlapWith`, ranking, `variationFor`, `breakdownRows`,
  `resolvePhrases`/`sigWords`/`oneTypo` e quanto serve da `text.ts`.
- Input dati minimo comune a client e server: `categories`, `items`,
  `variations` (pantry, byItem). `src/lib/ai/order/custom-dish.ts` diventa un
  sottile adattatore sopra la libreria; il comportamento dell'ordine AI
  cambia solo nella regola di scelta (sotto).

### Nuova regola di ranking

- **Candidati**: solo piatti che accettano variazioni (`id in byItem`, presenza
  della chiave — vedi memoria "gate on key presence"), della categoria indicata
  se il testo ne nomina una ("pizza", "piadina"…), altrimenti di **tutte** le
  categorie.
- Per ogni candidato: `variationFor` → numero righe (tolti + aggiunti) e
  prezzo finale. Ordinamento: righe ↑, |finale − base| ↑, finale ↓.
- Somiglianza (`overlapWith`) del vincitore < soglia → modalità "Fuori menù"
  sul segnaposto della categoria del vincitore, stesso prezzo.
- Conseguenza: i piatti senza variazioni non sono più basi possibili (oggi
  `proposeCustomDish` li considerava e passava a "Fuori menù"). Il campo
  `similar`/`range` della risposta AI va ricalcolato sui nuovi candidati.

### Ricerca (cassa e telefono)

- Un hook (es. `useCustomDishSuggestion(query, menuData)`) calcola la proposta
  a ogni modifica della query (con debounce leggero se serve: menu da migliaia
  di voci, vedi memoria "Menu scale").
- **Quando mostrarla**: la query riconosce almeno 2 ingredienti noti, oppure
  una categoria + almeno 1 ingrediente; e il vincitore richiede almeno 1
  variazione (con 0 variazioni è un piatto del menu, già nei risultati normali).
- **Come appare**: una scheda in cima ai risultati, sia in `pos/page.tsx` sia
  in `order-screen.tsx`:

  ```
  ✨ Su misura                 € 11,50
     Burrata e crudo
     + Granella di pistacchio
                          [ Aggiungi ]
  ```

  In "Fuori menù" mostra il nome libero e gli ingredienti.
- **Aggiungi**: modalità variazione → `addItem(base, modifiers)` come dal
  foglio variazioni; "Fuori menù" → riga sul segnaposto con `custom_name` e
  prezzo calcolato (come fa oggi `order-dialog.tsx`). Visibile solo con il
  permesso `take_orders` e una destinazione (tavolo/asporto), come il
  pulsante AI.

### Indipendenza dal modulo AI

- La funzione non dipende da `ai.enabled`. Il segnaposto "Fuori menù" va
  ottenuto da una route non protetta dal guard AI (es. spostare
  `ensureCustomItem` dietro `/api/menu/custom-item`; la route AI può restare
  come alias). La soglia di somiglianza va letta anche con il modulo AI spento
  (default sensato se assente).

### Test

- Unit sulla libreria: regola di ranking (righe, coerenza prezzo, più
  costoso a parità), soglia Fuori menù, categorie non pizza, base implicita
  solo per categorie a codice.
- I test esistenti dell'ordine AI (`llm_tests`, unit su custom-dish) vanno
  aggiornati dove si aspettavano "il più economico".
- Verifica nel browser integrato: cassa desktop e vista telefono (375px).

## Lasciato a chi costruisce

- Nome e posizione esatti del modulo condiviso e dell'hook.
- Soglia di debounce e parsing della query (riuso di `normalize`/`tokenize` di
  `lib/menu-search.ts`).
- Testi i18n (it + en) per la scheda.
