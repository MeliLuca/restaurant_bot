# Ordine in pausa: design

Data: 2026-12-18. Stato: da approvare.

## Scopo

Chi prende un ordine può sospenderlo, fare altro e riprenderlo, anche da un altro dispositivo. Vale per tavoli e asporto, su Android e desktop. Si possono tenere in pausa quanti ordini si vogliono.

## Obiettivi

- Bottone **Pausa**, stile outline arancione.
- L'ordine sospeso è visibile a tutti i dispositivi, in tempo reale.
- Card o riga con bordo arancione tratteggiato e scritta **"In attesa di invio"**.
- Segnale in mappa sala, nella vista a griglia e nella lista asporto.
- Il conto già inviato del tavolo resta sempre consultabile per intero.

## Fuori scope

- Più ordini in pausa distinti sullo stesso tavolo o sottoconto (si usano i sottoconti).
- Invio automatico, scadenze, notifiche.
- Stampa, schermo cucina e statistiche: un ordine in pausa non esiste per loro.
- Un quinto colore dei tavoli: i quattro stati restano invariati.

## Approcci considerati

| Approccio | Vantaggio | Costo |
|---|---|---|
| A. Salvato solo sul dispositivo | Poco lavoro, nessuna migrazione | Cassa e colleghi non vedono nulla |
| **B. Salvato nel database** (scelto) | Visibile e riprendibile ovunque | Migrazione e gestione dei conflitti |

Scartato anche: salvare le righe in pausa in `order_items` con uno stato. Toccherebbe totali, stampe, cucina e statistiche, con rischio di inviare o conteggiare piatti sospesi.

## Regole

### Cosa è "in pausa"

Qualsiasi riga non inviata lasciata indietro: con il bottone Pausa, oppure uscendo dalla schermata d'ordine (indietro, cambio tavolo in cassa, cambio pagina). Se non ci sono righe non inviate, non si crea nulla. Se il telefono si sospende o la scheda si chiude, le righe non devono andare perse (salvataggio su `visibilitychange`/`pagehide`).

### Pausa

- Salva righe (con variazioni, note, prezzi manuali, riga coperto) e numero coperti.
- Un tavolo libero diventa "occupato".
- Dopo un salvataggio riuscito, righe locali, stash `drafts` e `draftCovers` di quel target vengono svuotati. La verità è solo il database: nessuna copia locale può ricomparire o finire sul conto al pagamento.
- Se il salvataggio fallisce (rete assente), le righe restano sul dispositivo e compare un errore. Non si cambia schermata.
- Telefono: si torna alla pagina del tavolo (o alla lista asporto).
- Desktop: per un tavolo si torna in Sala e si apre il dialog del tavolo; per l'asporto si torna al tabellone asporto.

### Ripresa

- **Riprendi** sulla card, oppure aggiungere un piatto a quel tavolo/asporto: le righe tornano nel ticket.
- La ripresa ripristina anche i coperti in `draftCovers` e rigenera i `lineId`. La richiesta dei coperti aspetta che gli ordini in pausa siano caricati: un tavolo in pausa non richiede di nuovo i coperti, nemmeno su un altro dispositivo.
- Consultare non riprende: guardare conto, Sala o cassa lascia l'ordine in pausa.
- Mentre è ripreso, la riga nel database resta, marcata con dispositivo e nome. Gli altri vedono "In modifica da <nome>" e possono **Prendi in mano** con conferma. Chi perde la titolarità scarta la propria copia locale, con un avviso.
- L'invio di un ordine ripreso cancella prima la riga con un'unica operazione nel database, condizionata a `claimed_by` = questo dispositivo. Se non cancella nulla, non invia e avvisa: niente doppie comande. Un ordine mai messo in pausa si invia come oggi.
- **Elimina** (con conferma) scarta l'ordine in pausa. Il tavolo torna libero solo se era stata la pausa a occuparlo e non ha altro; un tavolo già occupato prima resta occupato.

### Consultazione con ordine in pausa

Le righe in pausa stanno in un riquadro separato, fuori dal totale del conto. Il conto inviato si apre e si legge per intero come oggi (dettaglio tavolo, conto, dialog in Sala, cassa). Il riquadro mostra righe e totale in attesa.

### Pagamento, spostamento, cancellazione

**Un tavolo con un ordine in pausa non si libera mai.** La regola sta nel database (trigger su `tables`: finché esiste una riga in `parked_orders`, lo stato resta "occupato"), perché il tavolo può essere liberato da più strade: pagamento in cassa, pagamento online QR (`src/lib/orders/server-ops.ts`), divisione conto, cambio tavolo, rimozione dell'ultima riga. In quei casi il client non mostra la richiesta sporco/libero.

| Caso | Comportamento |
|---|---|
| Pagamento o divisione, tavolo | Avviso. "Paga comunque": l'ordine in pausa resta, il tavolo resta occupato, niente richiesta sporco/libero. |
| Pagamento, asporto | Avviso. "Paga comunque" scarta le righe in pausa, e l'avviso lo dice. |
| Cambio tavolo, intero conto | L'ordine in pausa lo segue, dentro la stessa RPC `move_order_items`. Se la destinazione ne ha già uno, le righe si uniscono. |
| Cambio tavolo, parziale | L'ordine in pausa resta sul tavolo di partenza. |
| Tavolo con solo un ordine in pausa | Non si sposta: va ripreso e inviato prima. |
| Eliminazione ordini tavolo o asporto | Elimina anche l'ordine in pausa; la conferma lo dice. |

## Interfaccia

### Bottone Pausa

Outline arancione, icona pausa, testo "Pausa" (IT) / "Hold" (EN). Attivo solo con righe non inviate.

- Telefono: nel foglio "Rivedi", accanto a "Invia in cucina", in tutte le varianti A/B/C. Non deve chiudere la misurazione UI test come invio.
- Desktop: nel footer della cassa.

### Card "In attesa di invio"

Bordo arancione tratteggiato; titolo, chi e quando, righe, totale, Riprendi, Elimina.

Compare in: dettaglio tavolo (telefono), dialog tavolo (Sala desktop), conto, ticket in cassa. I sottoconti che esistono solo in pausa compaiono anche nel selettore sottoconti.

### Asporto

Nel tabellone desktop, nella lista del telefono e nel selettore asporto della cassa: nome o #numero in **arancione**, bordo tratteggiato arancione, scritta "In attesa di invio".

### Sala

1. **Badge ⏸ arancione** in basso a sinistra del tavolo nella mappa (gli altri angoli sono occupati). Stesso badge sulla card della griglia, desktop e telefono. Deve avere un bordo di contrasto per leggersi sul giallo e sul marrone.
2. **Contatore "⏸ N in attesa"** in testa alla Sala (desktop e telefono), nascosto se zero. Apre l'elenco di tavoli e asporti in pausa; toccando una voce si apre il tavolo o l'asporto.

## Dati

Nuova tabella `parked_orders`:

| Campo | Note |
|---|---|
| `id` | uuid |
| `table_id`, `subtable` | per i tavoli; `on delete cascade` |
| `order_id` | per l'asporto (l'ordine esiste già quando si aggiungono piatti); `on delete cascade` |
| `lines` | jsonb, le `TicketLine` così come sono |
| `covers` | int, facoltativo |
| `parked_by`, `parked_at`, `updated_at` | chi e quando |
| `claimed_by`, `claimed_name` | dispositivo che lo ha ripreso, facoltativi |

Vincoli: esattamente uno tra `table_id` e `order_id`; unico per tavolo+sottoconto e unico per `order_id`. Grant come le altre tabelle (`anon`, `authenticated`) e aggiunta alla publication `supabase_realtime`.

## Tempo reale

Oggi solo la Sala ascolta le modifiche (`use-floor-data`). Serve un unico archivio condiviso degli ordini in pausa, con una sola sottoscrizione, usato da: Sala, dettaglio tavolo, conto, cassa e le tre viste asporto. Si ricarica anche al ritorno in primo piano.

## Errori e conflitti

- Pausa da parte di chi è titolare della riga (l'ha ripresa): **sostituisce** le righe.
- Pausa da parte di chi non l'ha mai ripresa, con una riga già presente e libera: **unisce** le righe. Se un altro la sta modificando, la pausa è **rifiutata** e i piatti restano sul dispositivo.
- Invio fallito dopo aver consumato la riga: l'ordine torna in pausa o resta nel ticket, non si perde.
- Ordine asporto chiuso o cancellato altrove: la riga sparisce in cascata o viene ignorata.

## Verifica

- Test unitari: fusione righe, ripresa, perdita della titolarità, salvataggio quando il target corrente non è ancora nello stash `drafts`.
- Prova con due dispositivi: pausa, mappa aggiornata, ripresa, invio.
- Sempre su dev (:3001), mai su :3000.

## Lasciato a chi implementa

Forma del hook condiviso tra desktop e telefono, identificativo del dispositivo, disposizione interna della card.
