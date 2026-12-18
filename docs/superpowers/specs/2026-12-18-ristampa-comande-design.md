# Ristampa comande

## Intento
A volte un biglietto si perde fisicamente. Dalla cassa si deve poter ristampare una comanda già inviata (Bar, Cucina, Pizzeria…) oppure solo alcuni piatti. Non è un nuovo ordine: conto, totali e stato delle righe non cambiano.

## Cosa si vede

### Cassa (/pos)
1. **Comanda intera:** menù `⋯` del tavolo/asporto → **"Ristampa comande"**. Dialog con le comande di quell'ordine, la più recente in alto: ora, stazione (nome stampante), etichetta; bottone **Ristampa** per riga.
2. **Singoli piatti:** selezione di righe **già inviate** nel conto → nella barra azioni **"Ristampa"** → comanda con solo quelle righe (tutta la quantità della riga), ciascuna alla sua stazione, formato compatto.

### Telefono (/m, conto del tavolo/asporto, varianti A e B)
Bottone **"Ristampa"** accanto a Pre-conto → bottom sheet con due schede:
- **Comande:** stessa lista della cassa, bottone Ristampa per riga.
- **Piatti:** righe già inviate con casella di spunta → "Ristampa (N)".
Lo sheet è un componente unico usato da entrambe le varianti del conto.

Ovunque: riga **`RISTAMPA`** in cima al biglietto.

## Regole
- Comanda intera = byte salvati in `print_jobs` (kind `comanda` / `cambio_tavolo`) rispediti identici, con `RISTAMPA` stampato prima. Se nel frattempo un piatto è stato tolto, la ristampa lo mostra (copia fedele).
- Comande in coda (`held`) o scartate non compaiono nella lista: la coda ha già la sua ristampa.
- Singoli piatti: `ProductionTicket.banner = ["RISTAMPA"]` (stesso meccanismo di CAMBIO TAVOLO), costruiti come una comanda normale per gli `orderItemIds` scelti.
- Righe non inviate: "Ristampa" non compare.
- Ogni ristampa è un nuovo `print_jobs` (stessa coda/stato stampante delle comande).

## Approcci
- **A. Rispedire il biglietto salvato (scelto):** copia identica, nessuna migrazione.
- **B. Ricostruire dalle righe del conto:** riflette il conto attuale, ma serve salvare le righe di ogni biglietto (migrazione) e le comande vecchie non sarebbero ristampabili.

## Fuori scopo
Scelta parziale della quantità di una riga, ristampa conti (esiste già).

## Vincoli
- `ticket-header.tsx`, `ticket-panel.tsx`, `api.ts`, `dictionaries.ts` hanno modifiche non salvate di un'altra sessione: aggiungere solo i propri pezzi, commit dei soli propri hunk.
- Testi in it + en (`src/lib/i18n`).
- Verifica su :3001 con stampante finta, mai :3000.

## Lasciato al costruttore
Logica condivisa cassa/telefono (lista comande, chiamate API) in un solo posto. Nome e forma della route API (es. `POST /api/print/reprint` con `{ jobId }` oppure `{ orderId, orderItemIds }`), come comporre i byte di `RISTAMPA` (escpos esistente), etichetta della riga nel dialog.
