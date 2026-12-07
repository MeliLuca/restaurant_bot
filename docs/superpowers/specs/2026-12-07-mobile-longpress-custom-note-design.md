# Telefono: pressione lunga sul prodotto + nota personalizzata

Approvato dall'utente il 2026-12-07 (discussione in chat, tutte le proposte accettate).

## Perché
Sul telefono un piatto con modifiche richiede tre passaggi: aggiungere il prodotto, aprire il carrello e poi "Ingredienti".
Manca anche un modo per scrivere un'istruzione libera alla cucina, per esempio "senza sale" o "taglio per bambino", quando la nota non è tra le note rapide.

## Obiettivi
- Solo sul telefono (`/m`). Tenendo premuto un prodotto si apre l'editor delle variazioni, in modalità "nuovo piatto".
- Nuovo campo **Nota personalizzata**: non cambia il prezzo e si stampa sulla comanda.

## Fuori scopo
- La cassa del computer resta com'è.
- Vibrazione: l'app Android non ha il permesso `VIBRATE`. Si aggiunge in seguito, sul branch dell'app.

## Design
- **Pressione lunga**: 500 ms. La riga si riempie progressivamente di colore durante la pressione.
  - Il tocco breve continua ad aggiungere subito il prodotto.
  - Se il dito si sposta di più di 10 px, oppure se il sistema annulla il tocco (scorrimento), la pressione non scatta.
  - Il click che segue una pressione lunga viene ignorato.
  - Il menù contestuale e la selezione del testo di Android sono bloccati.
- **Editor in modalità aggiunta**: lo stesso `VariationScreen`, con queste aggiunte:
  - selettore della quantità;
  - pulsante "Aggiungi".
  - Contenuto: togli ingredienti, aggiungi ingredienti, note rapide, nota personalizzata e prezzo (solo con permesso).
- **Sempre una riga nuova** se c'è almeno una modifica: un piatto modificato non si unisce mai a una riga esistente.
  - Senza modifiche si comporta come un tocco normale (unisce N pezzi).
  - Una riga con prezzo modificato non riceve più i tocchi successivi.
- **Nota personalizzata**:
  - al massimo 60 caratteri;
  - le virgole diventano " - " (la virgola separa le note in `order_items.notes`);
  - a capo e spazi multipli vengono compressi.
  - Viene salvata come un elemento in più di `TicketLine.notes`. In modifica si riconosce perché non compare nella lista delle note rapide.
  - Si può modificare anche dal pulsante della riga nel carrello, prima dell'invio.
- **Permessi**: nessun permesso nuovo (basta `take_orders`).
- **Stampa**:
  - comanda: sì, come le note rapide (maiuscolo, tra asterischi);
  - display cucina: sì;
  - **conto e pre-conto: nessuna nota**, né rapide né personalizzate (decisione dell'utente). Le variazioni +/- restano.

## Lasciato a chi implementa
Lo stile dell'animazione, i testi esatti e dove mettere le funzioni pure.
