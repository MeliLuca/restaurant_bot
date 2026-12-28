# Impostazioni: coerenza e usabilità

Stato: approvato il 28/12/2026.

## Intento

Impostazioni è uno strumento di lavoro usato da ruoli diversi. Oggi le sottopagine sono allineate in modo diverso, alcune liste sono molto lunghe e nascondono altre impostazioni in fondo, e lo stesso testo di stampa si modifica in due posti. Si vuole che ogni pagina si presenti allo stesso modo, che ogni cosa si trovi senza scorrere e che ogni ruolo veda solo ciò che può modificare.

## Situazione di partenza

Misure su dev, finestra 1440×900, 28/12/2026.

| Pagina | Titolo a sinistra (px) | Altezza (schermate) |
|---|---|---|
| Generale | 248 | 3,2 |
| Menù | 248 | 0,8 (solo prima scheda) |
| Tavoli ed etichette | 248 | 8 (90 tavoli, 639 controlli) |
| Mappe sala | 248 | 1,6 |
| Moduli | **472** | 3 |
| Disponibilità | 248 | 3,1 (160 ingredienti) |
| Asporto | **472** | 2,6 (23 righe con "Salva", 2 limiti impostati) |
| Ordini QR | **408** | 1,3 |
| Stampanti | 248 | 1,1 |
| Modelli di stampa | 248 | 1,2 |
| Testi di stampa | 248 | vista solo vuota: su dev non ci sono modelli |

- La differenza di allineamento viene da `mx-auto`, presente solo in Asporto, Moduli e Ordini QR.
- Ogni pagina ricopia titolo, navigazione, errore, caricamento e messaggio di permesso mancante.
- Convivono quattro modi di salvare: immediato, un "Salva" per riga, barra in basso, "Salva" per scheda.
- Tavolo, etichetta, categoria e ruolo si eliminano con un clic, senza conferma. Altrove la conferma è a volte `window.confirm`, a volte una finestra dell'app.

## Obiettivi

1. Stesso bordo sinistro, stessa struttura e stesse regole in tutte le pagine.
2. Nessuna impostazione nascosta in fondo a una lista.
3. Liste lunghe con ricerca, filtri e modifica di gruppo.
4. Ogni sezione dice a cosa serve e in che stato è.
5. Una sola fonte per "quale permesso apre quale pagina".
6. Stampa: un solo posto per ogni modifica, nessuna funzione doppia.

## Fuori scopo

- Controllo dei permessi nel database: oggi i permessi nascondono solo le schermate. Limite noto, da trattare a parte.
- Editor a tutto schermo di mappe e tavoli unibili.
- Aspetto dei biglietti stampati.
- Interfaccia telefono `/m`.

## Da evitare

- Chip o righe che si allargano per modificare un dettaglio: si usa il pannello a destra.
- Perdita di accesso per un ruolo esistente.
- Modifiche perse senza avviso.

## Approcci considerati

**Navigazione**
- **A. Chip in alto (scelta dall'utente):** come in Generale. Le 10 voci dovrebbero stare in due righe a 1024 px. La posizione di una voce può cambiare con la larghezza.
- **B. Menu verticale:** posizioni fisse, ma toglie 214 px di larghezza al contenuto.

**Stampa**
- **Tre schede, Stampanti / Modelli / Testi:** scartata, lo stesso testo resta modificabile in due posti.
- **Due schede, Stampanti / Comande e conti (scelta dall'utente):** un solo posto per modificare un modello.

**Permessi**
- **Tenere le chiavi attuali:** chi gestisce il menù modifica anche Asporto, chi gestisce la sala anche Moduli e AI. Scartata, contraria all'obiettivo dei ruoli.
- **Due chiavi nuove (scelta):** servono una migrazione e due voci in più nei ruoli.

## Navigazione

Chip a sinistra, come oggi in Generale, in quest'ordine. Una linea sottile separa i gruppi.

| Gruppo | Chip | Permesso |
|---|---|---|
| Locale | Generale | nessuno |
| | Personale e ruoli (nuova) | `manage_staff` |
| | Stampa | `manage_printers` oppure `edit_print_texts` |
| Menù | Menù | `manage_menu` |
| | Disponibilità | `manage_availability` |
| | Asporto | `manage_takeaway` (nuovo) |
| | Ordini QR | `manage_qr_ordering` |
| Sala | Tavoli ed etichette | `manage_floor` |
| | Mappe sala | `manage_floor` |
| | Moduli | `manage_modules` (nuovo) |

- Le chip senza permesso non compaiono. Un gruppo vuoto non lascia una linea orfana, e una linea non resta sola a fine riga.
- La chip resta attiva anche nelle pagine interne (oggi il confronto è esatto).
- Un solo elenco pagina → permesso guida sia le chip sia il blocco della pagina. Chi apre un indirizzo senza permesso vede il messaggio comune.

## Regole comuni

**Struttura.** Un componente unico contiene titolo "Impostazioni", chip e contenuto. Bordo sinistro sempre uguale, mai centrato. Due larghezze: normale (`max-w-3xl`) e larga per Mappe e Stampa. Le chip usano la stessa larghezza massima in ogni pagina, così non si spostano cambiando pagina. Gli editor a tutto schermo sotto `/settings` restano fuori dalla struttura: non usare un `layout.tsx` che li avvolga.

**Stati.** Un solo aspetto per caricamento, errore con "Riprova", permesso mancante e lista vuota. La lista vuota dice cosa fare.

**Sezioni.** Titolo, una riga di spiegazione e, dove serve, lo stato attuale (per esempio "2 limiti attivi su 23").

**Schede.** Una pagina con più argomenti usa schede in alto. La scheda aperta sta nell'indirizzo, così tasto indietro e link funzionano.

**Liste lunghe.**
- Ricerca sempre visibile, senza distinzione di accenti e maiuscole (`normalize` in `src/lib/menu-search`).
- Intestazioni di colonna, conteggio dei risultati, messaggio se non si trova nulla.
- Selezione multipla con caselle e barra di azioni, come oggi in Menù. "Seleziona tutti" vale solo per i risultati filtrati.
- Cambiare ricerca o filtro non tocca la selezione. La barra mostra sempre il totale selezionato.
- Il dettaglio di un elemento si modifica nel pannello a destra (`SheetContent side="right"`).
- "Aggiungi" sta in alto, non in fondo alla lista.

**Salvataggio.**
- Interruttori, scelte singole e azioni di gruppo: subito, con messaggio di conferma.
- Campi da scrivere: una barra "Modifiche non salvate" con Annulla e Salva, visibile solo se serve.
- Nel pannello a destra: Annulla e Salva in fondo al pannello.
- Uscire con modifiche non salvate chiede conferma, anche cambiando chip o scheda.

**Eliminazioni.** Sempre la stessa finestra dell'app, con il nome dell'elemento, l'effetto e un pulsante specifico ("Elimina tavolo 12"). `window.confirm` sparisce da Impostazioni, tranne che negli editor a tutto schermo fuori scopo.

**Accessibilità.** Pulsanti da almeno 44 px, uso completo da tastiera, colore mai come unico segnale. Testi in `it` e `en`.

## Pagine

### Generale
Solo Lingua, Interfaccia e "Accesso come". L'elenco dei propri permessi resta, raggruppato per area.

### Personale e ruoli (nuova, `/settings/staff`)
- **Personale:** la lista di oggi, con ricerca oltre 10 persone.
- **Ruoli:** lista dei ruoli con numero di persone e permessi attivi. Un clic apre il pannello a destra con i permessi raggruppati per area (Sala, Ordini e cassa, Menù, Stampa, Analisi, Gestione) e la spiegazione sotto ogni voce.
- Ogni permesso è un interruttore con salvataggio immediato.
- Restano le protezioni di oggi: almeno una persona con `manage_staff`, e nessun ruolo eliminabile se assegnato.

### Tavoli ed etichette
- **Tavoli:** colonne Tavolo, Posti, Etichette. Ricerca per nome, filtri per etichetta e posti.
- Azioni di gruppo: aggiungi etichetta, togli etichetta, cambia posti. Usare `setTablesCapacity`, `addTagToTables` e `removeTagFromTables`, già in `src/lib/settings-api.ts`.
- Nome, posti, etichette ed eliminazione di un tavolo nel pannello a destra.
- **Etichette:** nome e numero di tavoli. L'eliminazione dice da quanti tavoli sparisce.
- `TableRow` è usato anche da Mappe sala e dal suo editor: non modificarlo.

### Disponibilità
- In alto **Esauriti ora**: ingredienti esauriti e voci non disponibili, con motivo e "Ripristina".
- Sotto, **Ingredienti**: ricerca, selezione multipla, "Segna esauriti" e "Segna disponibili".
- Durante il servizio il gesto resta di un tocco: toccare un ingrediente ne cambia subito lo stato. La selezione multipla si attiva con un pulsante "Seleziona più ingredienti".
- Ogni riga dice quante voci di menù usa l'ingrediente.

### Asporto
- **Fasce orarie:** come oggi.
- **Limiti:** solo le categorie con un limite, con il testo di oggi ("20 ogni 1 h") e lo stato attivo o sospeso.
- "Aggiungi limite" apre il pannello: una o più categorie con ricerca, numero di pezzi, durata. Lo stesso limite si applica a ciascuna categoria, non alla somma, e il pannello lo dice.
- Attivo/sospeso è un interruttore immediato. Le modifiche passano dal pannello.

### Moduli
- Elenco dei moduli: nome, descrizione, interruttore acceso/spento, "Impostazioni".
- "Impostazioni" apre la pagina del modulo: `/settings/modules/smart-floor` e `/settings/modules/ai`.
- L'interruttore è immediato e non dipende dalle modifiche in corso.
- Assistente AI compare solo se disponibile, come oggi. Un modulo nuovo è una riga in più.
- Il link a `/settings/modules` in `src/components/ai/kitchen-tab.tsx` va portato alla pagina del modulo AI.

### Menù
- Schede: **Voci**, **Categorie**, **Ingredienti**, **Note rapide**.
- Voci non cambia. Le altre tre sono i blocchi di oggi, separati.
- Categorie e Ingredienti hanno la ricerca. Categorie ha anche "Cambia stampante" di gruppo.
- L'eliminazione di una categoria chiede conferma.

### Ordini QR, Mappe sala
Solo regole comuni. Ordini QR mantiene le tre schede.

## Stampa

### Scheda Stampanti (`/settings/printers`)
Stampanti di rete e modello usato da ciascuna. Richiede `manage_printers`.

### Scheda Comande e conti (`/settings/print-templates`)
- Modelli divisi in Comanda e Conto, con anteprima e stampanti che li usano, come oggi.
- **Dati ricevuta** si sposta qui: è contenuto stampato. Solo con `manage_printers`.
- Chi ha solo `edit_print_texts` vede i modelli salvati con "Modifica testi", senza creare, duplicare o eliminare. Non vede la scheda Stampanti.
- `/settings/print-texts` rimanda qui.

### Un modello (`/settings/print-templates/[id]`)

```
‹ Comande e conti    Conto cassa    Usato da: Cassa

[ Testi ]  [ Disposizione ]
┌──────────────────────────┐  ┌───────────────┐
│ Intestazione             │  │               │
│ [ Benvenuti!           ] │  │   ANTEPRIMA   │
│ Nota finale              │  │   dal vivo    │
│ [ Servizio incluso     ] │  │               │
└──────────────────────────┘  └───────────────┘
  Modifiche non salvate         [Annulla] [Salva]
```

- Si apre su **Testi**. Un modello senza blocchi di testo si apre su **Disposizione**, se l'utente può vederla.
- **Testi:** un campo per ogni blocco di testo. Toccare una riga dell'anteprima porta al suo campo.
- **Disposizione:** l'editor di oggi (blocchi, stile, nome, carta, stampa di prova), solo con `manage_printers`. Il contenuto di un blocco di testo non si scrive qui: un pulsante "Modifica testo" porta al campo in Testi. L'etichetta del blocco resta in Disposizione.
- Una sola bozza, una sola anteprima e un solo Salva per le due viste. Passare da una all'altra non perde nulla.
- I dati del locale nell'anteprima vengono da Dati ricevuta: in Testi una riga lo spiega, con link per chi può modificarli.

### Salvataggio
- Con `manage_printers`: `updatePrintTemplate` salva l'intero modello.
- Con solo `edit_print_texts`: `savePrintTexts`, la cui route rifiuta tutto tranne i testi. Le due strade restano separate apposta.
- Entrambe inviano l'`updated_at` letto all'apertura e scrivono solo se è ancora uguale. Se è cambiato: "Questo modello è stato modificato da un altro dispositivo", con "Ricarica" (perde la bozza, detto chiaramente) e "Resta qui" (per copiare i testi). Mai sovrascrivere in silenzio.
- Dopo un salvataggio riuscito la pagina usa il nuovo `updated_at`, così il salvataggio seguente non risulta in conflitto.

### Codice da unire
Una sola versione di: caricamento di modelli, stampanti e dati ricevuta (oggi copiato in tre pagine); `usersOf` (oggi due versioni); selettore Conto / Preconto / Parziale; avviso di uscita; bozza e anteprima. `print-texts-editor.tsx` sparisce.

Aggiornare i messaggi dell'app che indicano un percorso cambiato (per esempio "Impostazioni → Stampanti" in `dictionaries.ts`).

## Permessi nuovi

| Chiave | Nome | Assegnata in automatico a |
|---|---|---|
| `manage_takeaway` | Gestisci asporto | ruoli con `manage_menu` |
| `manage_modules` | Gestisci moduli | ruoli con `manage_floor` |

- Migrazione che aggiunge senza togliere, ripetibile, sullo schema di `20260918030000_takeaway_permission.sql`. Aggiornare anche `supabase/seed.sql`.
- `auth-gate.tsx` rilegge i permessi dal database a ogni apertura o ricarica dell'app: non serve un nuovo accesso, basta ricaricare.
- In produzione la migrazione va applicata prima della nuova versione dell'app.

## Fasi

1. **Base, in questa sessione:** struttura comune, chip, elenco permessi, migrazione, componenti condivisi (ricerca, barra di selezione, barra di salvataggio, conferma di eliminazione, avviso di uscita). Tutte le pagine passano alla struttura: l'allineamento è risolto qui.
2. **Pagine, in sessioni innestate:** partono dalla fase 1 già committata, ciascuna in un worktree e sul proprio ramo.
   - Tavoli ed etichette
   - Disponibilità e Asporto
   - Personale e ruoli, Generale, Moduli
   - Menù
   - Stampa
3. **Chiusura, in questa sessione:** unione dei rami, Ordini QR e Mappe, verifica completa.

I file delle sessioni non si sovrappongono, tranne `src/lib/i18n/dictionaries.ts`: ogni sessione mette le proprie chiavi in un file separato sotto `src/lib/i18n/`, come già fanno `cassa` e `qr`. Chi trova un difetto in un componente condiviso lo segnala alla sessione principale, senza modificarlo.

## Verifica

- Solo su dev (:3001). Mai su :3000, che è produzione. Stampe con stampante finta.
- Bordo sinistro del titolo e delle chip identico in tutte le pagine a 1440 e 1024 px.
- Nessuno scorrimento orizzontale a 1440, 1024 e 375 px.
- Tavoli, con 90 tavoli: etichetta data a 3 tavoli insieme; ricerca e filtri; Etichette raggiungibile senza scorrere.
- Prova con quattro ruoli: Admin, solo `edit_print_texts`, solo `manage_takeaway`, nessun permesso di gestione. Anche aprendo gli indirizzi a mano.
- Migrazione: i ruoli esistenti vedono le stesse pagine di prima.
- Stampa: due finestre sullo stesso modello, la seconda che salva riceve l'avviso. Due salvataggi di fila dalla stessa finestra funzionano.
- Test automatici per elenco permessi, ricerca, conflitto di salvataggio e rifiuto della route testi.
- `npm run test`, `npm run lint`, `npm run build`.
- Skill `ux-review` prima di chiudere ogni pagina.

## Lasciato al costruttore

Nomi e forma dei componenti condivisi, testi esatti delle spiegazioni, aspetto della linea tra i gruppi, dettagli dell'avviso di uscita con il router di Next 14.
