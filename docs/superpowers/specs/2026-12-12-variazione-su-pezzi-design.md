# Variazione sui pezzi già in ordine (telefono) — test V1/V2

Data: 2026-12-12 · Stato: bozza da approvare

## Perché

Al tavolo tre persone: due vogliono un Tegamino Diavola senza funghi, una la
Diavola normale. Il cameriere tocca **+** tre volte (3× Diavola), poi tiene
premuto sulla Diavola per variarla. Oggi la schermata variazioni parte da
quantità 1 e **aggiunge** una pizza nuova: si finisce con 4 Diavola. Il
titolare vuole che la variazione **trasformi** i pezzi già messi, non che ne
aggiunga.

Come per il layout (test A/B/C), il comportamento si prova dal vivo in due
versioni, V1 e V2, scelte a mano per telefono.

## Com'è oggi (fatti dal codice)

- Pressione lunga su una riga del menù → `setComposeItem(item)` → schermata
  variazioni in modalità "add" (A: `mobile/components/variation-screen.tsx`;
  B e C: `mobile/variants/b/order/variation-sheet.tsx`), quantità iniziale 1.
  Conferma → `handleCompose` → `addLines` di una riga nuova, mai unita.
  Stesso codice copiato in `mobile/components/order-screen.tsx`,
  `variants/b/order/index.tsx`, `variants/c/index.tsx`.
- `addItem` (il **+**) unisce solo nella riga "semplice" dello stesso piatto
  (stessi modificatori, niente note, niente su misura, prezzo non forzato):
  quindi esiste al massimo **una** riga semplice in sospeso per piatto.
- "Ingredienti" sulla riga dal foglio ordine (`setLineModifiers`) varia già
  **tutta** la riga. Cassa desktop: la matita fa lo stesso. Restano così.

## Obiettivi / non obiettivi / anti-obiettivi

- **Obiettivi:** pressione lunga su un piatto con N pezzi semplici in sospeso
  → la variazione si applica a una parte o a tutti quegli N pezzi, senza
  aggiungerne; due versioni dell'interfaccia (V1, V2) confrontabili con
  misure; scelta della versione per telefono, indipendente da A/B/C.
- **Non obiettivi:** cassa desktop; righe già inviate in cucina; la modifica
  da "Ingredienti" sul foglio ordine; rotazione automatica delle versioni;
  il comportamento di oggi come terza versione (decisione dell'utente: solo
  V1 e V2).
- **Anti-obiettivi:** un numero di pezzi diverso da quello voluto (la
  conversione non crea né perde pezzi); una variazione che finisce su pezzi
  che il cameriere non ha scelto; pezzi variati uniti a quelli semplici.

## Approcci considerati

1. **Interruttore separato V1/V2 (scelto dall'utente).** Selettore per
   telefono accanto al badge A/B/C, salvato in localStorage. Le combinazioni
   layout × variazione restano misurabili separatamente.
2. **Versione legata al layout** (A = V1, B/C = V2). Meno lavoro, ma i
   risultati si confondono: scartato.

## Comportamento comune a V1 e V2

- **N** = quantità della riga semplice in sospeso di quel piatto (0 se non
  c'è). Righe variate, con note, su misura, a prezzo forzato o già inviate
  non contano.
- **N = 0:** come oggi — riga nuova, quantità da 1, stepper libero.
- **N > 0 (conversione):** si scelgono quanti degli N pezzi variare
  (1…N, massimo N — *mia scelta*: per variarne di più si fa + dopo; evita di
  aggiungere pezzi per sbaglio). Alla conferma:
  - la riga semplice scende di quel numero (sparisce se arriva a 0);
  - i pezzi scelti diventano una riga variata, nella posizione della riga
    semplice (subito dopo, se la semplice resta) — *mia scelta*, così le due
    righe si leggono vicine;
  - se esiste già in sospeso una riga **identica** dello stesso piatto
    (stessi modificatori, stesse note, stesso prezzo base), i pezzi si
    uniscono a quella invece di fare una riga doppia.
- Conferma senza nessun cambiamento (niente ingredienti, note, prezzo):
  con N > 0 non succede nulla (chiude); con N = 0 come oggi (N tocchi +).
- **Anteprima** sopra il pulsante di conferma, in entrambe le versioni:
  `2 × − FUNGHI · 1 × normale` (la parte "normale" solo se ne resta).
- Pulsante: "Applica a 2" invece di "Aggiungi" quando N > 0.
- L'unione con una riga identica vale anche con N = 0 (pressione lunga
  ripetuta con la stessa variazione) — *mia scelta*, coerente con sopra.

## V1 — "Tutte, poi abbassi"

Lo stepper quantità esistente, iniziale **N**, limitato a 1…N, con sotto
"su N in ordine". Nessun altro cambiamento alla schermata.

## V2 — "Scegli i pezzi"

Al posto dello stepper, una fila di caselle numerate 1…N, **tutte
spuntate** all'inizio; tocco = spunta/togli; almeno una deve restare
spuntata (l'ultima non si toglie). Accanto: "2 di 3". I pezzi sono
identici, quindi conta solo il numero di spunte; le caselle vanno a capo
oltre la larghezza (bersagli ≥ 44 px).

## Interruttore V1/V2

- Store nuovo come `variant-store.ts`: `useVarModeStore`, chiave
  localStorage `rms-var-mode`, valori `"V1" | "V2"`, default `"V1"`,
  `ENABLED_VAR_MODES` per spegnerne una.
- Selettore nell'header accanto al badge A/B/C (stesso stile, mostra
  "V1"/"V2", tocco = cambia).
- Vale per tutte e tre le schermate A, B, C (e per l'asporto, che usa A).

## Misure

Stesso registro `.rms/ui-ab-{prod|dev}.jsonl` via `/api/ui-test`:

- ogni giro registra anche `varMode` (cambio a metà giro → `switched`,
  come per il layout);
- eventi nuovi: apertura in conversione (con N), conferma (pezzi scelti,
  N, millisecondi dall'apertura), **correzione rapida** = entro 10 s dalla
  conferma un − su quel piatto, o la riapertura di una delle due righe
  coinvolte;
- le correzioni dopo l'invio non si misurano automaticamente: le segnala
  il titolare insieme al voto 1–7 per versione.

## Lasciato al costruttore

- Nome e firma dell'azione nel `ticket-store` (una sola, usata dalle tre
  schermate; logica pura testata con i casi: N=3 varia 2, varia 3, unione
  con riga identica, nessun cambiamento, prezzo forzato).
- Dove calcolare N (helper condiviso che ripete il criterio di `addItem`
  per "riga semplice": va estratto e riusato, non copiato).
- Testi italiani/inglesi nelle chiavi i18n esistenti (`m.*`).
