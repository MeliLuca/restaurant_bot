# Righe uguali raggruppate nell'ordine

Data: 2026-12-18 · Stato: approvato dall'utente in chat · Sostituisce "una riga
per pezzo" (`2026-12-18-una-riga-per-pezzo-design.md`) per + e riepilogo

## Perché

Con una riga per pezzo il riepilogo "Rivedi" diventa lungo e ripetitivo.
L'utente vuole gli articoli uguali raggruppati, e un codice pulito, senza
regole scritte caso per caso.

## Comportamento

- Stesso piatto, stesse variazioni, stesse note, stesso prezzo = **una riga
  con la quantità**, anche per i piatti su misura.
- **+ e −** in Rivedi cambiano la quantità di quella riga.
- **+ dal menù** aumenta la riga semplice del piatto, o la crea.
- **Pressione lunga dal menù**: aggiunge 1 pezzo nuovo già variato; si somma
  a una riga identica se c'è.
- **Pressione lunga (o "Variazioni") in Rivedi**: cambia **tutta la riga**. Su
  3× Margherita, togliere la mozzarella dà 3× senza mozzarella. Per variarne
  una sola tra quelle già in ordine: − sulla riga, poi pressione lunga dal menù.
- Il coperto è una riga come le altre, sempre in cima.

## Come

Una sola regola nell'archivio delle righe (`src/stores/ticket-store.ts`):
`contentKey` dice cosa rende una riga quella che è, `tidy` unisce le righe con
la stessa chiave. Ogni azione che aggiunge o modifica righe passa da `tidy`;
le schermate non sanno niente di raggruppamento.

Variazioni, note e prezzo si confermano con **una** azione (`editLine`), e i
prezzi di più righe con un'altra (`setLinePrices`): in due passi, la prima
modifica potrebbe unire la riga a un'altra e la seconda non la troverebbe più.

## Approcci scartati

- Raggruppare solo a schermo in Rivedi, lasciando una riga per pezzo
  nell'archivio: + e − dovrebbero tradurre ogni volta il gruppo in pezzi.
- In Rivedi, la pressione lunga stacca 1 pezzo dal gruppo: scartato
  dall'utente.

## Vale per

Telefono, layout A, B e C, e cassa (stesso archivio), tavoli e asporto. Non
cambiano comande, conto e righe già inviate.
