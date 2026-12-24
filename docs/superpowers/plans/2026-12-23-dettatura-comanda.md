# Piano: dettare la comanda a voce sul telefono

> **Stato: proposta, 23/12/2026. Da approvare da Luca.** Nessun codice scritto, nulla installato o scaricato.
> Le voci *(da verificare)* sono ipotesi: le fasi 0 e 1 servono a confermarle prima di sviluppare.

## 1. Obiettivo

Il cameriere tiene premuto un pulsante, ripete la comanda seguendo uno schema fisso, controlla le righe sullo schermo e le aggiunge all'ordine.

Ha senso solo se è **più veloce che toccare il menu**, senza aumentare gli errori in cucina.

### Deciso da Luca

- Comanda intera a voce.
- Tutto offline: i telefoni non hanno Internet. Resta il Wi-Fi locale verso il server, già necessario oggi.
- Nessuna AI per interpretare il testo: regole fisse.
- Le pizze si chiamano **con gli ingredienti**.

### Proposto, da confermare

- Trascrizione fatta sul telefono da un modello piccolo. Luca ha chiesto se è possibile; la scelta definitiva dipende dalle fasi 0 e 1. Alternativa offline: il server locale.

### Fuori dal piano

- Parlato libero e correzioni a voce ("anzi", "togli").
- Registrazione dei clienti: parla solo il cameriere.
- Invio automatico in cucina.
- Dettatura in chat, note e ricerca. Il pulsante potrà essere riusato in seguito.
- iPhone e telefoni senza l'app Android: il pulsante non compare.

## 2. Come funziona

1. Il cameriere apre il tavolo e il menu come oggi. Tavolo e coperti non si dettano.
2. Tiene premuto il microfono, parla, rilascia.
3. Il telefono trascrive. L'audio resta in memoria e viene eliminato subito: non si salva e non si invia.
4. Il testo va al server locale, che trova piatti, quantità e variazioni nel menu.
5. Compare la schermata di controllo. Il cameriere corregge toccando.
6. "Aggiungi all'ordine": le righe entrano nell'ordine da inviare, come se fossero state toccate. L'invio in cucina resta il pulsante di oggi.

### Schermata di controllo

```
Hai detto: "due radicchio salsiccia senza cipolla
poi una crudo burrata poi due leffe rossa media"
------------------------------------------------
 2  Pizza  radicchio, salsiccia           [- +]
    ! senza cipolla: non presente nel piatto
 1  Pizza su misura  crudo, burrata        [- +]
    ? controlla
 2  Leffe Rossa Media                      [- +]
------------------------------------------------
 [ Ridetta ]                [ Aggiungi 3 righe ]
```

- Riga sicura: pronta.
- Riga dubbia: 2-3 alternative da toccare.
- Parte non capita: visibile in rosso, da correggere o eliminare. **Mai scartata in silenzio.** Finché ce n'è una, "Aggiungi" resta disattivato.
- Allergia nominata: avviso bloccante con conferma esplicita. Il testo sull'allergia resta visibile.

## 3. Regole di dettatura

Schema: **quantità, piatto, "senza…", "con…", nota rapida. "Poi" prima del piatto successivo.**

| Regola | Giusto | Sbagliato |
| --- | --- | --- |
| Quantità sempre detta, anche "una" | "una radicchio salsiccia" | "radicchio salsiccia" |
| "Poi" tra due piatti | "una tonno cipolla **poi** una porchetta funghi" | "una tonno cipolla una porchetta funghi" |
| Pizza: solo gli ingredienti, senza dire "base" | "due porchetta funghi" | "due base porchetta funghi" (accettato, ma inutile) |
| Bruschetta: dirlo sempre | "una **bruschetta** tonno cipolla" | "una tonno cipolla" (diventa una pizza) |
| Piatto sempre ripetuto | "una tonno cipolla **poi** una tonno cipolla senza mozzarella" | "due tonno cipolla, una senza mozzarella" |
| Bevande: nome e formato | "due Leffe rossa media" | "due rosse medie" |
| Altri piatti: il nome nel menu | "un hamburger…" | |
| Correzioni: sullo schermo | tocca la riga | "anzi", "togli" |

Se la quantità manca, il piatto viene proposto con quantità 1 e segnato come dubbio.

### Perché gli ingredienti funzionano

Controllo sul menu di sviluppo del 23/12/2026, sui nomi e sugli ingredienti collegati a ogni piatto:

- 74 voci pizza e 38 bruschette: **nessuna coppia ha gli stessi ingredienti** nella stessa categoria.
- Solo 2 coppie di pizze e 2 di bruschette hanno gli ingredienti di una contenuti interamente nell'altra (per esempio rucola e grana; bresaola, rucola e grana). Vince la corrispondenza esatta.
- **Tutte e 38 le bruschette** hanno gli stessi ingredienti di una pizza: per questo "bruschetta" va sempre detto.
- **"Wurstel" è sia una pizza sia un piatto unico.** Il lettore attuale cerca prima il nome esatto, quindi "una wurstel" diventerebbe il piatto unico. Proposta: dire "**pizza** wurstel"; senza "pizza" l'app chiede quale dei due.
- **40 pizze su 74 distano un solo ingrediente da un'altra** (per esempio tonno e cipolla; tonno e olive nere). Una parola capita male può quindi dare una pizza vera ma sbagliata, senza che l'app se ne accorga. È il rischio principale: per questo gli ingredienti trovati si mostrano sempre per esteso e la fase 0 conta gli errori non segnalati.
- Tre voci non hanno ingredienti collegati e si chiamano per nome: "Pizza pesce", "Schiacciata" e la base "pomodoro mozzarella".
- Circa 80 ingredienti distinti per le pizze: vocabolario piccolo, favorevole alla trascrizione.
- Una combinazione che non è nel menu diventa una proposta "Su misura", con la logica già esistente.

### Parole ambigue da definire con Luca

| Parola detta | Proposta |
| --- | --- |
| "prosciutto" | Prosciutto cotto |
| "crudo" | Prosciutto crudo, compreso "crudo di Parma" |
| "funghi" | Funghi normali; "porcini", "chiodini" e "misto bosco" vanno detti |
| "salamino" | Salamino piccante |
| "bufala" | Mozzarella di bufala |
| "pancetta" | Chiedere: affumicata o arrotolata |
| "speck" | Tutti gli speck, compreso "di Sauris" |

Nel menu di sviluppo alcuni ingredienti sono registrati con più nomi: "prosciutto" e "prosciutto cotto"; "misto bosco", "funghi misto bosco" e "misto funghi". Le regole devono trattarli come lo stesso ingrediente, se Luca conferma che lo sono.

## 4. Che cosa esiste e che cosa manca

| Parte | Oggi | Da fare |
| --- | --- | --- |
| Riconoscere pizze dagli ingredienti | Presente nel prototipo AI, con calcolo normale, senza AI (`src/lib/ai/order/match.ts`). Elenchi dettati senza virgole e senza la parola "pizza" *(da verificare)* | Riuso, più parole ambigue e nomi doppi |
| Leggere quantità, "senza", "con", note | Presente come riserva quando l'AI non risponde (`src/lib/ai/order/extract.ts`) | Adattarlo alla voce (sotto) |
| Pizze fuori menu | Presente (`src/lib/custom-dish`) | Riuso |
| Accesso | L'ordine da testo dipende dall'interruttore del prototipo AI | Percorso separato, funzionante ad AI spenta e senza Ollama |
| Schermata sul telefono | Assente; c'è solo quella della cassa | Nuova, condivisa dalle varianti A, B e C |
| Microfono nell'app Android | Assente: manca anche il permesso | Nuovo |
| Modello vocale | Assente | Dentro l'APK, senza download |

Adattamenti del lettore alla voce:

- "poi" come separatore principale. Senza virgole, oggi due piatti detti di seguito si fondono. "E" non deve dividere gli ingredienti.
- "Una senza cipolla", senza piatto: oggi viene **scartata senza avviso**. Deve comparire tra le parti non capite.
- Quantità oltre dieci dette a parole.
- "Quattro stagioni" non deve diventare quantità 4.
- Pronunce italiane di marche straniere (Krombacher, Hoegaarden, Weizen, Beck's), in un elenco modificabile.

## 5. Scelta del modello vocale

| Modello | A favore | Contro |
| --- | --- | --- |
| **Vosk small italiano**, 48 MB (primo candidato) | Leggero, nato per Android; può forse accettare solo le parole del menu *(da verificare per l'italiano)* | 17-26% di parole sbagliate nei test generali; le parole assenti dal suo dizionario non vengono riconosciute |
| **Whisper small**, circa 465 MB, meno se compresso | Probabilmente più preciso sul parlato generico | Forse troppo lento sull'XCover7; APK molto più grande |
| Server locale con modello grande (piano B) | Precisione probabilmente migliore | Serve un PC potente; l'audio viaggia sulla rete locale |

Parakeet v3 escluso: oltre 600 MB, rischioso con la memoria di questo telefono.

Se si usa il vocabolario del menu, l'elenco delle parole arriva dal gestionale: un piatto nuovo non richiede di aggiornare l'app, salvo parole sconosciute al modello.

## 6. Fasi

Ogni fase finisce con una decisione di Luca. Le soglie sono proposte.

### Fase 0. Prova di precisione sul Mac

Senza telefono kiosk e senza modificare il gestionale.

**Prima delle registrazioni, due controlli rapidi:**

- **Lettore:** 30 frasi scritte senza virgole, come uscirebbero dalla trascrizione, passate al lettore attuale. Non serve scaricare nulla.
- **Vocabolario:** tutte le parole del menu confrontate con il dizionario di Vosk (Leffe, Krombacher, Hoegaarden, friarielli, stracciatella, Sauris). Se ne mancano di importanti e non si possono aggiungere o sostituire con pronunce italiane, Vosk è escluso.

**Poi la prova vera:**

1. Luca e 2-3 camerieri, d'accordo a farsi registrare, dettano 20 comande con lo schema: metà in silenzio, metà con rumore di sala. Voce solo di chi detta.
2. Si trascrivono con Vosk (con e senza vocabolario del menu) e con Whisper small.
3. I testi passano dal lettore attuale, in una copia di prova, con il menu di sviluppo.
4. Si contano piatti, quantità e variazioni giusti, e gli errori **non segnalati**.
5. Le registrazioni si cancellano a fine prova.

**Si prosegue se**, con rumore: almeno 9 righe su 10 giuste senza correzioni, ed errori non segnalati non oltre 2 su 100. Altrimenti si valuta il piano B o ci si ferma.

Serve l'autorizzazione di Luca a scaricare i modelli.

### Fase 1. Prova di velocità sull'XCover7

App di prova minima con il modello scelto. **Solo quando la prova delle notifiche è finita e Luca dà il via.**

**Si prosegue se:** testo pronto entro 2 secondi dal rilascio per 15 secondi di parlato; app stabile per 50 dettature di fila; nessun effetto su chat e notifiche.

### Fase 2. Lettore e percorso senza AI

Adattamenti del capitolo 4. Si prova **scrivendo** le frasi, senza microfono: le trascrizioni reali della fase 0, errori compresi, diventano i casi di prova.

**Finita quando:** tutte le frasi "giuste" del capitolo 3 danno la riga attesa; nessuna parola sparisce; funziona con Ollama spento; la cassa ("Scrivi l'ordine") si comporta come prima.

### Fase 3. Microfono nell'app Android

- Permesso microfono concesso dall'app come Device Owner, senza finestre di sistema *(da verificare in kiosk)*. Riserva: concederlo via adb durante l'installazione, come già si fa per le notifiche.
- Registrazione solo mentre il pulsante è premuto, massimo 60 secondi, con segnale visibile e vibrazione.
- Solo le pagine del nostro server possono usare il microfono.
- Il modello resta caricato solo quanto serve, per non togliere memoria alla pagina.

**Dipendenza:** nel worktree `android-shell` ci sono modifiche non ancora in git di un'altra sessione. Vanno chiuse prima di iniziare.

### Fase 4. Schermata sul telefono

Pulsante accanto alla ricerca del menu e schermata di controllo del capitolo 2, unica per le tre varianti. Verifica con la checklist `ux-review`. Testi in italiano e inglese. Interruttore in Impostazioni, spento all'inizio.

**Finita quando:** funziona con una mano; Wi-Fi assente dà un messaggio chiaro e non perde il testo; il doppio tocco non duplica le righe.

### Fase 5. Collaudo e serata pilota

1. Prova completa sul server di sviluppo, mai in produzione.
2. Dieci comande uguali, a voce e toccando, con almeno due camerieri: si confrontano tempi ed errori.
3. Una serata con un solo telefono, confermata da Luca.
4. Aggiornare `docs/kiosk-installazione.md`: permesso microfono, nuova versione, prova nel capitolo 5.

**Si adotta se** la voce è più veloce nelle comande da almeno 4 piatti e non aumenta gli errori.

### Ordine

Fase 0, poi 1. Poi 2 e 3, indipendenti tra loro. Poi 4 e 5. Se la fase 0 o la 1 fallisce, non si è toccato il gestionale.

## 7. Rischi

| Rischio | Contromisura |
| --- | --- |
| Rumore di sala | Telefono vicino alla bocca, prova con rumore già in fase 0 |
| **Riga sbagliata ma plausibile** (40 pizze a un ingrediente di distanza) | Testo ascoltato sempre visibile, righe dubbie segnate, conferma obbligatoria |
| I camerieri dimenticano lo schema | Promemoria breve sotto il pulsante; "Ridetta" immediato |
| Marche straniere e dialetto | Elenco di pronunce; per le bevande resta il tocco |
| Telefono lento o memoria insufficiente | Fase 1 prima dello sviluppo |
| Nuova app da installare su ogni telefono | Un solo aggiornamento, dopo la fase 4 |

## 8. Da decidere

1. Le parole ambigue del capitolo 3.
2. Le soglie delle fasi 0, 1 e 5.
3. Chi registra le 20 comande, e quando.
4. "Wurstel": si dice "pizza wurstel", oppure sempre "pizza" davanti a tutte le pizze (più sicuro, più lungo)?
5. Trascrizione sul telefono confermata come prima strada?
6. I telefoni sono tutti XCover7 in kiosk?
7. Quale PC farà da server in produzione? Conta soprattutto per il piano B.

## 9. Fonti

- XCover7: https://www.gsmarena.com/samsung_galaxy_xcover7-12784.php
- Modelli Vosk: https://alphacephei.com/vosk/models
- Pesi Whisper: https://gist.github.com/danielrosehill/8de84be9e906b5a2d3b94e554e8961af
- Permessi e Device Owner: https://bayton.org/android/android-enterprise-faq/managing-runtime-permissions/
