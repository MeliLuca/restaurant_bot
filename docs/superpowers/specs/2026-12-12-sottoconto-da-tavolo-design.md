# Sottoconto dalla pagina del tavolo (telefono) — design

**Perché.** Oggi sul telefono "Nuovo sottoconto" si apre solo con una pressione lunga sul tavolo nella lista. Per fare più sottoconti il cameriere torna alla lista, ricerca il tavolo, tiene premuto e sceglie "Nuovo sottoconto", ogni volta. Anche aggiungere a un sottoconto già aperto richiede tre passaggi: card → conto → Aggiungi.

**Obiettivo.** Dalla pagina del tavolo (`/m/t/[id]`) si crea un sottoconto o si aggiunge a uno esistente con un tocco. Dopo l'invio si torna già alla pagina del tavolo, quindi il giro successivo è subito lì.

**Fuori dallo scopo.** Modello dati (un ordine per sottoconto), stampe separate, cassa da PC, foglio della pressione lunga (resta com'è).

## Approcci
- **Scelto: pulsanti nella pagina del tavolo.** "Sottoconto" accanto ad "Aggiungi ordine" e [+] su ogni card. È la modifica più piccola e riusa la scelta del nome che esiste già.
- Scartato: un ordine unico con etichetta "di chi è" su ogni riga. Cambierebbe il modello dati e le stampe, che all'utente vanno bene.
- Scartato: aprire il foglio azioni anche dalla pagina del tavolo. Mette un menu in più tra il cameriere e l'azione.

## Design
1. Pagina tavolo: due pulsanti grandi affiancati, **Aggiungi ordine** (tutto il tavolo) e **Sottoconto**.
2. "Sottoconto" apre sulla stessa pagina la scelta del foglio azioni: numeri liberi 1–4 e un campo per il nome con "Vai". Si arriva a `mRoutes.order(tableId, nome)`. La scelta diventa un componente condiviso (`NewSplitForm`) usato sia dal foglio sia dalla pagina.
3. Ogni card di conto ha un pulsante **[+]** che porta all'ordine di quel conto. Il resto della card apre il conto, come oggi. (Scelta mia: il [+] va su tutte le card, anche "Tutto il tavolo", per coerenza.)
4. Testi nuovi in it+en: `m.splitButton`, `m.addToSplitAria`.
