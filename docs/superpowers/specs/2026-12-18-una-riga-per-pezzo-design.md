# Una riga per pezzo: variazioni diverse sullo stesso piatto (telefono)

Data: 2026-12-18 · Stato: bozza da approvare · Sostituisce il test V1/V2
(`2026-12-12-variazione-su-pezzi-design.md`)

## Perché

Al tavolo: una 1202, una 1202 −mozzarella, una 1202 −pomodoro +alici. Oggi è
lento e poco chiaro. La pressione lunga ha due significati scelti dal sistema
("trasforma quelle già messe" oppure "aggiungine una nuova"). Inoltre le
pizze uguali sono un gruppo "1202 ×3", non tre pizze, quindi non si sa su
quale si agisce. I dati di produzione (10 giorni) dicono che 33 righe variate
su 36 hanno 1 pezzo, e che i camerieri scrivono ingredienti nella nota libera
("Speck", "Maio") invece di aggiungerli.

## Regole decise dall'utente

- **+ e − sono gli unici che aggiungono e tolgono pezzi.**
- **La pressione lunga apre sempre e solo le variazioni**: non aggiunge mai.
- Pattern scelti: (1) una riga per pezzo mentre si ordina, raggruppate dopo;
  (2) la pressione lunga varia l'ultimo pezzo aggiunto; (3) "Ripeti" duplica
  una riga.

## Obiettivi / non obiettivi / anti-obiettivi

- **Obiettivi:** ogni pizza è una cosa visibile e toccabile da sola; il caso
  "3 pizze, 3 variazioni" si fa con + e pressioni lunghe, senza controlli
  di quantità o di scelta dei pezzi.
- **Non obiettivi:** cassa desktop (`/pos`); comande e conto (raggruppano già
  gli uguali: comande compatte, conto per codice); come è fatta dentro la
  schermata variazioni.
- **Anti-obiettivi:** una pressione lunga che aggiunge o toglie pezzi; una
  variazione che finisce su una pizza diversa da quella che il cameriere ha
  in mente; 10 birre che diventano 10 righe.

## Approcci considerati

1. **Una riga per pezzo (scelto).** Ogni + su un piatto variabile crea una
   riga sua.
2. Caselle per pezzo, pizza per pizza con frecce, tabella pizze × ingredienti:
   scartati dall'utente (troppi controlli aggiunti).

## Comportamento

### 1. Una riga per pezzo
- Sui piatti **variabili** (con variazioni attive o con note rapide: gli
  stessi per cui oggi c'è la modifica riga), ogni + crea una riga nuova di
  1 pezzo. **Mia scelta:** bevande, coperto e piatti senza modifica restano
  raggruppati ("10× Birra"), sennò la lista diventa illeggibile.
- Nel riepilogo ordine le righe dello stesso piatto si vedono una sotto
  l'altra, ciascuna con le sue variazioni scritte sotto.
- − sul menù toglie l'ultima pizza **semplice** di quel piatto; se non ce ne
  sono, l'ultima aggiunta (regola di oggi, `lineToDecrement`).
- All'invio ogni riga va in cucina com'è; comande e conto raggruppano gli
  uguali come già fanno. **Mia scelta:** nessuna fusione prima dell'invio,
  così ciò che si vede è ciò che si manda.

### 2. La pressione lunga varia l'ultimo pezzo
- Sul menù: apre le variazioni dell'**ultima riga aggiunta** di quel piatto.
  Conferma = sostituisce le variazioni di quella riga, niente altro.
- Nel riepilogo ordine: la pressione lunga su una riga apre le variazioni di
  **quella** riga (oltre al pulsante "Varianti" che resta).
- Piatto non ancora in ordine: la pressione lunga non apre nulla e mostra per
  2 secondi "Aggiungi prima con +". **Mia scelta,** perché la pressione lunga
  non deve aggiungere.
- La schermata variazioni non ha più quantità né "Aggiungi"/"Applica a N":
  il pulsante dice **Salva**.

### 3. Ripeti
- Nel riepilogo ordine, sulle righe con variazioni o note: pulsante
  **Ripeti**, che aggiunge subito sotto una riga identica di 1 pezzo.
- Esempio: due persone "senza funghi" = +, pressione lunga, togli funghi,
  Salva, Ripeti.

### Il test V1/V2 si toglie
Badge V1/V2, scelta dei pezzi (`PiecePicker`, `ConversionPreview`), la
conversione in `composeVariation` e i campi di registro collegati
(`varMode`, `conversion*`, `partialConversions`, `quickFixes`) spariscono:
con una riga per pezzo non c'è più nulla da convertire. Il registro A/B/C
resta.

## Vale per

Telefono, layout A, B e C (condividono il negozio dell'ordine; C ha vinto
ma A e B restano attivi), tavoli e asporto.

## Lasciato al costruttore

- Come `addItem` sa che un piatto è variabile (un flag passato dalle
  schermate, che già sanno `hasVariations` / `canEditLine`).
- La riga "ultima aggiunta" di un piatto: l'ultima in ordine di lista.
- Testi IT/EN per "Ripeti", "Salva", "Aggiungi prima con +".
- Test del negozio: + crea righe separate solo sui variabili; pressione
  lunga sull'ultima; Ripeti; − sulla semplice.
