# Piano: versione desktop col dito sull'Orderman Magellan N97

> **Stato: proposta, 23/12/2026. Da approvare da Luca.** Nessun codice scritto.
> Le voci *(da verificare)* sono ipotesi: la fase 0 le controlla sul PC vero.

## 1. Obiettivo

Usare la cassa solo con il dito, in piedi e di fretta: nessun tasto mancato, nessun tavolo sbagliato, nessuna funzione che richieda mouse o tastiera fisica.

### Deciso da Luca (23/12/2026)

- Schermo da 15,1", 1024×768.
- Solo dito: niente tastiera, niente mouse.
- Pagine da adattare: quelle di servizio, cioè Cassa, Sala, Asporti, Prenotazioni, Cucina, Chat e la schermata del PIN.
- Il Magellan sarà cassa **e** server.

### Proposto, da confermare

- Una sola interfaccia desktop adatta al dito, senza "modalità touch" separata.
- Tastiera a schermo fatta dentro l'app, uguale su Windows e Linux.
- Pressione lunga su un piatto anche in cassa, come sul telefono.

### Fuori dal piano

- Installare server, database e stampe sul Magellan: piano a parte (punto 8).
- Impostazioni, Statistiche, Analisi, editor di mappe e stampe: restano da mouse.
- Versione telefono (`/m`).
- Cassetto, display cliente, lettori Dallas/NFC/impronta.
- Nuovo stile grafico: colori e disposizione generale restano quelli di oggi.

## 2. Il PC

Fonti: [scheda tecnica Orderman](https://orderman.com/wp-content/uploads/Orderman-Magellan-Product-Sheet-v3-ITALIANO-1.pdf) e [pagina prodotto](https://orderman.com/it/product/orderman-magellan/).

- Schermo 15,1" 1024×768, touch capacitivo a 10 dita.
- 8 GB di memoria e 128 GB di disco di serie.
- Windows 10 IoT, Windows 11 IoT o Linux.
- **Una presa di rete di serie.** Seconda presa e Wi-Fi solo come opzioni.

Su questo schermo 1 px è circa 0,30 mm. Un tasto comodo per il dito è circa 9-10 mm, cioè **32 px**.

| Misura | 16 px | 28 px | 32 px | 36 px | 44 px | 56 px |
|---|---|---|---|---|---|---|
| In millimetri | 4,8 | 8,4 | 9,6 | 10,8 | 13,2 | 16,8 |

**Conseguenza:** i tasti di oggi sono quasi tutti già abbastanza grandi. Manca lo spazio. Ingrandire tutto peggiorerebbe la situazione. I 32 px servono a decidere che cosa va corretto; ciò che si corregge va portato a 44 px, la regola del progetto.

L'ingrandimento di sistema va tenuto al 100%: dal 125% lo schermo può essere scambiato per un telefono, finire su `/m` e perdere i comandi riservati alla cassa.

## 3. Com'è oggi a 1024×768

Misurato nel browser il 23/12/2026 su DB di sviluppo, con il mouse. Il dito vero non è ancora provato.

**Va già bene:** Invia e Paga (17 mm), piatti del menù, righe del conto, tastierino PIN, selettore tavoli, zoom a due dita sulla mappa.

| # | Dove | Problema | Gravità |
|---|---|---|---|
| 1 | Mappa Sala | Lato corto tipico dei tavoli 13 px, cioè 3,9 mm. Un tocco apre subito il conto: tavolo sbagliato facile | Alta |
| 2 | Tutti i campi di testo | Senza tastiera fisica non si scrive: ricerca piatti, nomi asporto, prenotazioni, note | Alta |
| 3 | Varianti → Aggiungi | Nessun ingrediente proposto finché non si scrive | Alta |
| 4 | Tutte le pagine | La barra laterale non scorre. Con 10 voci (Assistente attivo) "Cambia utente" è fuori schermo; con 9 ci sta solo a schermo intero | Media |
| 5 | Cassa | Importo sul tasto Paga troncato ("$4…") quando ci sono righe da inviare | Alta |
| 6 | Cassa | La barra laterale occupa 224 px su 1024; al conto ne restano circa 440 | Media |
| 7 | Cassa | Barra comandi con sole icone; senza mouse il nome non compare mai | Media |
| 8 | Finestre | X di chiusura 16 px, cioè 4,8 mm. Sposta è alta circa 690 px e Nuovo asporto circa 620 su 768: con una tastiera aperta non ci stanno | Alta |
| 9 | Sala | Cinque file di filtri sopra la mappa: alla mappa resta circa metà altezza | Media |
| 10 | Cucina | Linguette delle postazioni 28 px, cioè 8,4 mm | Bassa |
| 11 | Tutta l'app | Dopo un tocco il tasto può restare grigio; nel menù si confonde con "già ordinato" *(da verificare)* | Media |
| 12 | Tutta l'app | Pizzico che ingrandisce la pagina, strisciata laterale che torna indietro *(da verificare)* | Media |
| 13 | Tutta l'app | Motivo di un comando spento visibile solo col mouse | Bassa |

## 4. Strade possibili

| Strada | Pro | Contro |
|---|---|---|
| A. Aprire l'app così com'è | Nessuno sviluppo | Tavoli piccoli e nessun modo di scrivere: non si lavora solo col dito |
| **B. Una sola interfaccia desktop, compatta sotto i 1280 px e adatta al dito** | Una versione da mantenere, come già scelto per il telefono. Sugli schermi grandi cambia poco | Va ricontrollato anche il desktop largo |
| C. Pagina cassa separata per il Magellan | Libertà totale | Due casse da mantenere e provare a ogni modifica |

**Consigliata: B.**

Il touch non va riconosciuto in automatico: alcuni schermi si dichiarano "mouse". La tastiera a schermo si accende per dispositivo in Impostazioni.

## 5. Fasi

Ogni fase si prova e si mette in produzione da sola. Il Magellan può però lavorare **senza tastiera fisica solo dopo la fase 3**. Prima serve una tastiera USB di appoggio.

### Fase 0 — Prova sul PC vero

- [ ] Aprire la versione attuale sul Magellan, a schermo intero, collegata al server di sviluppo.
- [ ] Leggere spazio reale, tipo di puntatore e dita riconosciute.
- [ ] Provare tocco, pressione lunga, scorrimento del menù, pizzico, strisciata laterale, tasto che resta grigio.
- [ ] Toccare un campo: compare una tastiera di sistema? Quanto copre?
- [ ] Controllare la fluidità del menù completo.
- [ ] Correggere la tabella del punto 3 con i risultati.

Se il PC non è ancora disponibile si parte dalla fase 1: i problemi 1-10 sono già certi.

### Fase 1 — Spazio e base comune

- [ ] Barra laterale stretta (96 px, icona con nome sotto) sotto i 1280 px. "Cambia utente" sempre visibile; se le voci non ci stanno, la lista scorre (`src/components/layout/sidebar.tsx`).
- [ ] X delle finestre: area di tocco 44 px (`src/components/ui/dialog.tsx`, `sheet.tsx`).
- [ ] Il PC cassa non deve mai essere scambiato per un telefono, qualunque sia l'ingrandimento (`src/lib/device.ts`).
- [ ] Effetto "mouse sopra" solo dove c'è un mouse; al suo posto un effetto visibile mentre si preme.
- [ ] Bloccare zoom della pagina, ritorno indietro con strisciata, selezione del testo e menu contestuale sui tasti. La mappa mantiene il suo zoom.

### Fase 2 — Cassa

```
+----+----------------------------+--------------------+
|Sala| Tavolo 1 v   (4)       ... | Cerca...    [Menu] |
|Pren|  -   +  Var. Prez. Spos. X |--------------------|
|CASS|----------------------------| Birre alla spina   |
|Asp.| 1x Krombacher Media   5,00 | [piatto] [piatto]  |
|Cuc.| 1x 209 Base, wurstel  7,00 | [piatto] [piatto]  |
|Chat|----------------------------| [piatto] [piatto]  |
| .. | Totale               48,00 |                    |
|    | [Pausa] [     Invia      ] |                    |
|Esci| [Pre-conto][Dividi][Paga ] |                    |
+----+----------------------------+--------------------+
```

- [ ] Barra comandi: icona con nome sotto, sempre intera a ogni larghezza (`src/components/pos/line-action-bar.tsx`). Risolve anche "Elimina" tagliato a 1280 px.
- [ ] Importo su Paga mai troncato (`ticket-footer.tsx`).
- [ ] Varianti → Aggiungi: ingredienti più usati già pronti da toccare; la ricerca resta per gli altri (`variation-dialog.tsx`).
- [ ] Tastierino numerico per prezzo, sconto e prezzo base (`price-edit-dialog.tsx`, `variation-dialog.tsx`).
- [ ] Pressione lunga su un piatto = nuovo pezzo già variato. "Varianti" resta il percorso visibile.
- [ ] Motivo del comando spento scritto a schermo.

### Fase 3 — Tastiera a schermo nell'app

- [ ] Tastiera italiana in basso: compare toccando un campo, si chiude con un tasto. Tasti da almeno 10 mm.
- [ ] Versione numerica per telefono, coperti, quantità e orari.
- [ ] Vincolo: con una tastiera di circa 260 px restano circa 500 px. Campo in uso, risultati e conferma devono stare lì; le finestre più alte occupano tutto lo spazio rimasto e scorrono all'interno.
- [ ] Si accende per dispositivo in Impostazioni. Telefoni e desktop col mouse non cambiano.
- [ ] La tastiera di sistema non deve comparire insieme a quella dell'app *(da verificare)*.

### Fase 4 — Sala

- [ ] Filtri, orario e sale su due file al massimo; i filtri rari dietro un tasto.
- [ ] Mappa ruotata in automatico quando la sala è verticale e lo schermo orizzontale. La rotazione scelta a mano resta valida.
- [ ] Il tocco sceglie il tavolo più vicino entro pochi millimetri: non serve centrarlo (`src/components/floor-map/floor-map-view.tsx`).

I tavoli restano sotto i 9 mm anche dopo rotazione e recupero di spazio: la correzione decisiva è il tocco sul tavolo più vicino. In alternativa c'è già la vista Griglia, con riquadri da 144 px (43 mm), ma ne mostra solo 12 su 90 senza scorrere.

Effetto sul lato corto tipico di un tavolo:

| | px | mm |
|---|---|---|
| Oggi | 13 | 3,9 |
| Solo rotazione (provato) | 18 | 5,4 |
| Rotazione e filtri su due file (calcolato) | circa 25 | circa 7,5 |

### Fase 5 — Asporti, Prenotazioni, Cucina, Chat

- [ ] Linguette di Cucina a 44 px (valgono anche per il tablet in cucina). Altri comandi sotto i 32 px, se ne emergono: 44 px.
- [ ] Data e ora scelte col tocco, senza scrivere.
- [ ] Nessuna informazione visibile solo col mouse.

### Fase 6 — Avvio sul PC

- [ ] Browser a schermo intero che parte da solo all'accensione, ingrandimento 100%, gesti del browser spenti.
- [ ] Guida `docs/cassa-orderman-installazione.md`.

Va fatta insieme al piano server: dipende da Windows o Linux.

## 6. Come si verifica

- Controllo automatico a 1024×768, 1280×720 e 1536×864: elenco dei comandi sotto 32 px (tasti principali sotto 44 px), tagliati o troncati. Obiettivo: zero nelle pagine di servizio, esclusi i tavoli sulla mappa.
- Mappa: 20 tocchi su tavoli piccoli e vicini, zero tavoli sbagliati.
- Sul Magellan, solo col dito: aprire un tavolo, ordinare 5 piatti con 2 varianti, inviare, scontare, dividere, incassare; creare un asporto con nome; inserire una prenotazione.
- Checklist `ux-review` a ogni fase. Test esistenti verdi.
- Prove solo su sviluppo, mai sulla produzione `:3000`.

## 7. Attenzione

- `ticket-lines.tsx`, `variation-dialog.tsx`, `move-bill-form.tsx` e altri file hanno modifiche non ancora salvate in git ("abbondante"). Vanno chiuse prima della fase 2, che tocca gli stessi file.
- Barra laterale, finestre ed effetto mouse sono comuni a tutta l'app: ricontrollare a vista anche Impostazioni.

## 8. Server sul Magellan: cosa sappiamo già

Piano a parte, ma con effetti pratici da conoscere prima di comprare o installare.

- **Rete:** oggi la stampante è collegata al Mac con un cavo dedicato e i telefoni passano dal Wi-Fi. Il Magellan ha una presa di rete di serie. Serve la seconda presa opzionale, oppure uno switch che unisca stampante, PC e access point. La stampante attuale parla solo a 10 Mbit: lo switch deve accettare quella velocità.
- **Sistema:** Linux è la scelta consigliata. Docker gira senza macchina virtuale e gli script di avvio sono già in bash; vanno comunque corretti i comandi solo Mac (`caffeinate`, `ipconfig`, `open -a Docker`, `stat -f`).
- **Memoria:** i servizi del database di produzione occupano oggi circa 1,1 GB sul Mac. 8 GB dovrebbero bastare *(da verificare con il browser aperto e durante la compilazione)*.
- **Rischio:** se la cassa si spegne si fermano anche telefoni e stampe. Servono avvio automatico, copie dei dati su un altro dispositivo e una procedura di emergenza.

## 9. Domande aperte

1. Il Magellan è già disponibile per la fase 0?
2. Quale sistema ha installato: Windows o Linux? Non blocca le fasi 1-5.
