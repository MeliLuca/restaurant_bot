# Test A/B/C della UI mobile — presa ordine ai tavoli e conto

Data: 2026-12-11 · Stato: bozza da approvare · Obiettivo: in servizio **stasera**

## Perché

Il titolare vuole capire quale layout mobile è più intuitivo per prendere
ordinazioni e gestire la sala, provandoli dal vivo nella stessa serata, sugli
stessi dati (stesso DB di produzione, stesse comande, stesse stampe). Si parte
da **presa ordine al tavolo** e **schermata conto**; asporto e sala dopo.

Punti di frizione segnalati sulla UI attuale (OnePlus 5, 411 dp, font 100%):

1. Aggiungendo prodotti il font è troppo grande e il numero del tavolo non si
   legge; la schermata variazioni è troppo grande e le opzioni non si vedono.
2. La nota libera non è intuitiva: è un campo a una riga (h-12) che con la
   tastiera aperta resta schiacciato e non mostra il testo.
3. Nel riepilogo ordine numeri e tasti (−, +, Variazioni, cestino, 44 px,
   sempre visibili) pesano più del testo: vista dispersiva.
4. Il tasto centrale della barra è "Menù" (una consultazione); al suo posto
   un "Ordina veloce" che porta a un tavolo digitandone il numero.

## Obiettivi / non obiettivi / anti-obiettivi

- **Obiettivi:** 3 varianti selezionabili a mano su qualunque dispositivo
  (APK o Chrome mobile, 360–480 px di larghezza); dati identici per tutte;
  registrazione di quale variante ha inviato ogni comanda e in quanto tempo.
- **Non obiettivi stasera:** rotazione automatica delle varianti (rimandata,
  decisione dell'utente); asporto, mappa sala, cassa desktop; tablet.
- **Anti-obiettivi:** una variante che cambia cosa succede ai dati (coperti,
  stampa, prezzi, invio) → conti diversi a seconda di chi ha preso l'ordine.
  Qualsiasi rischio per la variante A, che resta la rete di sicurezza.

## Le varianti

- **A — attuale (controllo).** Codice invariato, salvo le chiamate di
  misurazione.
- **B — "Compatta".** Stesso percorso di A (categorie → piatti → rivedi → invia),
  ma: intestazione bassa con il nome del tavolo grande e sempre visibile;
  righe con nome in evidenza, varianti leggibili, quantità compatta a destra;
  i comandi della riga (−, +, Variazioni, elimina) compaiono **solo sulla riga
  toccata** (stesso schema della cassa desktop rifatta a ottobre); variazioni
  in un **pannello dal basso** compatto, sezioni più usate aperte e le altre a
  richiesta; **nota libera a più righe** che cresce mentre si scrive e resta
  sopra la tastiera, con le note rapide subito sopra.
- **C — "Veloce".** Prima si cerca, poi si sceglie: campo di ricerca sempre
  attivo in alto che accetta **codice** del listino o nome; risultati in lista
  compatta, un tocco aggiunge, tocco lungo apre le variazioni; categorie come
  riga di "chip" orizzontali per chi preferisce sfogliare; carrello come
  barra in basso. Righe del riepilogo come in B.
- **Conto:** A attuale; **B compatto** (righe compatte, totale fisso in basso,
  Stampa/Incassa/+ nella zona del pollice). La variante C usa il conto B.
- **"Ordina veloce":** in B e C il tasto centrale della barra diventa
  "Ordina veloce": tastierino numerico (con tasto "/" per i sottotavoli tipo
  102/1), il nome del tavolo digitato porta dritto a `/m/t/[id]/order`.
  Tavolo inesistente → messaggio, nessuna navigazione. In B e C il Menù si
  sposta come icona nell'intestazione della lista tavoli. A tiene il Menù.

Principi: gerarchia visiva (contenuto > comandi), zona del pollice e legge di
Fitts (azioni frequenti in basso, bersagli 44–48 px, non di più), rivelare per
gradi, riconoscere vs ricordare (B sfoglia, C digita).

## Come si sceglie la variante

Etichetta "A/B/C" nell'intestazione mobile: un tocco apre la scelta. La
scelta è **per dispositivo** (localStorage), predefinita A. Nessuna rotazione.
Funziona identica nell'APK e in un browser qualunque: le varianti vivono solo
nella web app, nessuna modifica all'APK.

## Misurazione (senza migrazioni DB stasera)

Hook condiviso `useUiTestRun(screen)` chiamato negli stessi punti da A, B e C:
apertura schermata ordine (start), apri variazioni, rimuovi riga, uso ricerca,
invio comanda (end). All'invio manda a una route API che **accoda una riga
JSON** in `logs/ui-ab.jsonl` sul server: variante, dispositivo (id casuale in
localStorage), tavolo, ora inizio/fine, durata, n. righe, n. variazioni
aperte, n. rimozioni, ricerca usata sì/no. Niente tabella nuova: nessuna
migrazione sulla produzione alle 18. I dati si leggono domani con uno script.
A fine serata: voto 1–7 "quanto è stato facile" per variante + una riga di
commento, raccolti a voce/foglio.

## Approcci considerati

1. **Una app, varianti come componenti separati scelti a runtime** — scelto.
   Stessi hook dati (`useOpenOrder`, `useOrderActions`, `useTicketStore`,
   `useBill`), solo la presentazione cambia. A non si tocca.
2. Rifattorizzare `order-screen.tsx` in logica + viste intercambiabili —
   più pulito a lungo termine, ma tocca A e non sta nel tempo di stasera.
   Si fa dopo, quando una variante vince.
3. Server separati per variante sullo stesso DB — scartato: processi da
   tenere allineati, fix che arrivano su una sola versione.

Conseguenza accettata dell'approccio 1: B e C **copiano** il componente di A
e ne cambiano la presentazione. Duplicazione voluta per un test; si riunifica
sulla variante vincente.

## Branch e lavoro in parallelo

Branch in `ui-ab/*`, worktree in `.claude/worktrees/ui-ab-*`:

| Branch | Chi | Dipende da | Tocca solo |
|---|---|---|---|
| `ui-ab/main` | integrazione (sessione principale) | dev | merge + fix |
| `ui-ab/base` | prima, da solo | dev | store variante, etichetta selettore in `m-header`, dispatcher `OrderScreen`/`BillView`, barra a tab variabile con slot centrale, hook + route misurazione, chiamate in A, stub `variants/{b,c}`, cartelle i18n vuote |
| `ui-ab/b-order` | agente 1 | base | `src/mobile/variants/b/order/**`, `src/lib/i18n/uiab/b-order.ts` |
| `ui-ab/b-bill` | agente 2 | base | `src/mobile/variants/b/bill/**`, `src/lib/i18n/uiab/b-bill.ts` |
| `ui-ab/c-order` | agente 3 | base | `src/mobile/variants/c/**`, `src/lib/i18n/uiab/c.ts` |
| `ui-ab/quick-order` | agente 4 | base | `src/mobile/variants/shared/quick-order/**`, `src/lib/i18n/uiab/quick.ts` |

Regola anti-conflitto: ogni file condiviso lo modifica **solo** `ui-ab/base`;
gli agenti creano/sostituiscono solo file nella propria cartella (ogni stub
creato da base ha un solo proprietario). Le chiavi i18n stanno in file per
agente, già importati da base in `dictionaries.ts`, sempre it + en.

C usa la schermata variazioni di A finché non c'è il pannello di B; in
integrazione si collega il pannello B anche a C (una riga).

Ordine: base (~45 min) → agenti 1–4 in parallelo (~1–1,5 h) → integrazione
in `ui-ab/main`: lint, typecheck, build, prova su dev :3001 col OnePlus
puntato al dev → merge in `dev` → `./rms prod deploy` **solo con l'OK
dell'utente**. Nessun push di `ui-ab/*` senza richiesta.

## Vincoli

- Mai test o scritture su :3000 / DB 553xx; prove su :3001.
- Regole esistenti da rispettare in tutte le varianti: richiesta coperti
  legata a `loaded` di `useOpenOrder`; le bozze coperti si scartano solo dopo
  il refetch post-invio; il nome stampato = nome menù; prezzi IVA inclusa.
- Testi nuovi in it + en.
- Larghezze 360–480 px, tastiera Android aperta, Android 10 WebView.

## Lasciato a chi costruisce

Dettagli grafici entro i principi sopra (spaziature, icone, animazioni),
struttura interna dei componenti, formato preciso della riga JSON.

## Rischio tempi

Sono le 17:30. Se alle ~19:00 una variante non è pronta e verificata, va in
produzione senza quella (l'etichetta mostra solo le varianti pronte). A non
cambia comunque.
