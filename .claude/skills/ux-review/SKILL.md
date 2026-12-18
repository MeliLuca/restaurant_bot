---
name: ux-review
description: "Usa SEMPRE prima di creare o modificare un componente UI o una schermata React di questo gestionale: qualsiasi file .tsx sotto src/components/, src/mobile/ o src/app/ (cassa desktop /pos, telefono /m, impostazioni, sala, cucina). Controlla il componente contro le regole e i pattern UX del progetto e riporta le violazioni prima di chiudere il lavoro."
---

# Revisione UX del componente

Regole decise con il titolare il 2026-12-18. Chi usa il gestionale: camerieri in piedi, di fretta, telefono in una mano; cassa al banco con il mouse o il dito. Ogni errore di design costa tempo in sala.

**Quando:** prima di scrivere il componente (per progettarlo bene) e di nuovo prima di chiudere (per controllarlo). Vale anche per le piccole modifiche: un pulsante nuovo, un gesto nuovo, una riga che cambia aspetto.

## Checklist

### 1. Prima l'oggetto, poi l'azione
L'utente sceglie *quale* cosa (quella pizza, quella riga, quel tavolo), poi cosa farle.
- Un gruppo ("1202 ×3") non è un oggetto su cui agire: per variare un pezzo deve poter toccare *quel* pezzo.
- ❌ Visto qui: pressione lunga su un piatto con N pezzi uguali che apre un selettore "quanti dei 3?" (stepper V1 / caselle V2, branch `feat/variazione-pezzi`). L'utente sceglie un numero invece di un oggetto.
- ✅ Cassa: tocco sulla riga, poi barra azioni della riga (`src/components/pos/ticket-lines.tsx`).

### 2. Manipolazione diretta
Si tocca la cosa da cambiare. Niente controlli aggiunti apposta per *scegliere su quali pezzi* agire (stepper, caselle, frecce).
- Non vale per −/+ della quantità sulle righe del menù telefono: quelli sono la cosa stessa.

### 3. Riconoscere, non ricordare
Ogni elemento mostra il suo stato. Niente da tenere a mente.
- Variazioni scritte sotto la riga (−mozzarella, +alici), non solo un'icona o un colore.
- Badge visibili per lo stato (QR/online, inviato/da inviare, in pausa).

### 4. Un gesto, un significato
Sul telefono: **+ aggiunge, − toglie, pressione lunga apre le variazioni e non aggiunge mai.**
- Lo stesso gesto non deve fare cose diverse a seconda di uno stato che il sistema sceglie e l'utente non vede.
- ❌ Visto qui: pressione lunga che a volte trasforma i pezzi già messi e a volte ne aggiunge uno nuovo.
- Gesto lungo: usa `src/hooks/use-long-press.ts`, non un timer copiato.

### 5. Una riga per pezzo mentre si ordina, raggruppate dopo
In presa ordine ogni pezzo è una riga sua (1202, 1202 −mozzarella, 1202 −pomodoro +alici). Comande e conto raggruppano gli uguali.
- ❌ Un default che ricomprime pezzi già messi separati. Raggruppare è compito della stampa e del conto, non dello schermo di ordinazione.

### 6. Agisci sull'ultimo aggiunto (selezione implicita)
Dopo un'aggiunta, l'azione successiva (variazione, Ripeti) va all'ultimo pezzo aggiunto senza chiedere quale. L'ultimo aggiunto si vede evidenziato.

### 7. Ripeti invece di ricomporre
Per un altro pezzo uguale a uno già variato: "Ripeti" duplica la riga con le sue variazioni. Mai obbligare a rifare la variazione da capo.

### 8. Annulla invece di "Sei sicuro?"
Azioni reversibili (togli riga, sposta, svuota bozza): esegui subito e offri **Annulla** (come l'annulla sulle righe inviate in cassa).
- Le azioni irreversibili tengono la conferma: pagamento, elimina tutti gli ordini del tavolo, chiusura serata.

### 9. Euristiche di base
- **Visibilità dello stato:** ogni tocco ha una risposta visibile subito (riga che compare, contatore, toast). Invio/stampa: mostra in corso/fatto/fallito.
- **Prevenzione errori:** disabilita ciò che non ha senso ora invece di dare errore dopo; default sicuri.
- **Coerenza:** stessa parola = stessa azione in tutta l'app; stessa posizione per la stessa azione tra cassa e telefono. Testi in i18n (`src/lib/i18n`), sia `it` sia `en`.
- **Bersagli ≥ 44 px sul telefono**, raggiungibili col pollice (azioni principali in basso), distanziati da quelli distruttivi.
- **Desktop / Impostazioni:** non far crescere chip o righe in linea per modificarle; apri il pannello a destra (`SheetContent side="right"`, `src/components/ui/sheet.tsx`). Chip = nome + al massimo un piccolo conteggio.

## Anti-pattern già incontrati
- **Due pulsanti con la stessa parola e significati diversi:** "+ Aggiungi" ingrediente nella scheda variazioni (`pos.addSection`) accanto a "Aggiungi €12,50" che mette il piatto nell'ordine (`m.addToOrder`). Usa verbi diversi per azioni diverse.
- **Un gesto con due significati scelti dal sistema:** vedi regola 4.
- **Un default che ricomprime pezzi già messi:** vedi regola 5.
- **Selettore di quantità per scegliere i pezzi da variare:** vedi regole 1–2.

## Cosa riportare
Per ogni regola 1–9: **ok** / **violazione** con `file:riga` e correzione proposta / **n.a.**. Correggi le violazioni prima di chiudere; se una correzione cambia un comportamento già deciso con l'utente, chiedi prima.
