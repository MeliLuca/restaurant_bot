// Impostazioni → Stampa: strings added with the two-tab page (2026-12-28), read
// as "settingsPrint.<key>"; add every key to both. The older ones are still
// under `printers` and `printTemplates` in dictionaries.ts.

export const settingsPrintIt = {
  templatesTab: "Comande e conti",
  failedLoad: "Impossibile caricare i dati di stampa. Controlla la connessione e riprova.",
  staleData: "Dati non aggiornati: ricarica la pagina",

  // Stampanti
  printersIntro: "Le stampanti in rete e il modello che usa ciascuna.",
  printersActive: "{active} attive su {total}",
  deletePrinterTitle: "Eliminare la stampante {name}?",
  deletePrinterEffect:
    "Le voci di menù che stampa passano a solo ricevuta. Si perdono anche le comande in coda per lei.",
  deleteNamed: "Elimina {name}",
  legacyOptions: "Solo per il modello Standard",

  // Comande e conti
  introManage:
    "Decidi cosa esce su comande e conti. Ogni stampante usa il modello scelto nella scheda Stampanti.",
  introTexts:
    "Cambia le scritte fisse di comande e conti: intestazioni, saluti, note. L'impaginazione resta com'è.",
  noTemplates: "Non ci sono ancora modelli da modificare. Deve crearne uno chi gestisce le stampanti.",
  editTexts: "Modifica testi",
  cardNoTexts: "Nessuna scritta fissa da modificare",
  deleteTemplateTitle: "Eliminare il modello {name}?",
  deleteTemplateEffect: "Nessuna stampante lo usa. Si perdono i suoi testi e la sua disposizione.",
  templateInUse: "Una stampante usa ancora questo modello: scegline prima un altro in Stampanti",

  // Dati ricevuta
  receiptIntro: "I dati del locale che comande e conti stampano da soli.",
  receiptEmpty: "Nessun dato inserito",
  receiptEdit: "Modifica dati ricevuta",

  // Un modello
  views: "Cosa modificare",
  viewTexts: "Testi",
  viewLayout: "Disposizione",
  editText: "Modifica testo",
  emptyText: "Ancora nessun testo",
  noTextBlocks: "Questo modello non ha scritte fisse.",
  noTextBlocksManage: "Per averne una, aggiungi un blocco Testo in Disposizione.",
  untitled: "Testo {n}",
  companyHint: "Nome, indirizzo, P.IVA, telefono e saluto del locale vengono da Dati ricevuta.",
  notATextLine: "Questa riga si compila da sola: qui si cambiano solo le scritte fisse",
  textTooLong: "Un testo supera i {max} caratteri: accorcialo",
  textsSaved: "Testi salvati",
  blockRemoved: "Blocco eliminato",
  undo: "Annulla",
  blockActions: "Altre azioni sul blocco",

  // Salvataggio in conflitto
  changedTitle: "Questo modello è stato modificato da un altro dispositivo",
  changedBody:
    "Le tue modifiche non sono state salvate. Se ricarichi vedi la versione nuova e perdi le tue modifiche. Se resti qui puoi prima copiare i tuoi testi.",
  reload: "Ricarica e perdi le modifiche",
  deletedTitle: "Questo modello è stato eliminato da un altro dispositivo",
  deletedBody:
    "Le tue modifiche non si possono più salvare. Se resti qui puoi copiare i tuoi testi; se esci li perdi.",
  backToTemplates: "Torna a Comande e conti",
  stayHere: "Resta qui",
};

export const settingsPrintEn: typeof settingsPrintIt = {
  templatesTab: "Tickets and bills",
  failedLoad: "Could not load the printing data. Check the connection and try again.",
  staleData: "This list is out of date: reload the page",

  printersIntro: "The printers on the network and the template each one uses.",
  printersActive: "{active} of {total} active",
  deletePrinterTitle: "Delete the printer {name}?",
  deletePrinterEffect:
    "The menu items it prints become receipt-only. The tickets queued for it are lost too.",
  deleteNamed: "Delete {name}",
  legacyOptions: "Only for the Standard template",

  introManage:
    "Decide what prints on kitchen tickets and bills. Each printer uses the template picked in the Printers tab.",
  introTexts:
    "Change the fixed wording on kitchen tickets and bills: headers, greetings, notes. The layout stays as it is.",
  noTemplates: "There are no templates to edit yet. Whoever manages the printers has to create one.",
  editTexts: "Edit texts",
  cardNoTexts: "No fixed wording to edit",
  deleteTemplateTitle: "Delete the template {name}?",
  deleteTemplateEffect: "No printer uses it. Its texts and its layout are lost.",
  templateInUse: "A printer still uses this template: pick another one in Printers first",

  receiptIntro: "The venue's details that tickets and bills print on their own.",
  receiptEmpty: "Nothing entered yet",
  receiptEdit: "Edit receipt details",

  views: "What to edit",
  viewTexts: "Texts",
  viewLayout: "Layout",
  editText: "Edit text",
  emptyText: "No text yet",
  noTextBlocks: "This template has no fixed wording.",
  noTextBlocksManage: "To have one, add a Text block in Layout.",
  untitled: "Text {n}",
  companyHint: "The venue's name, address, VAT number, phone and greeting come from Receipt details.",
  notATextLine: "This line fills itself in: only the fixed wording can be changed here",
  textTooLong: "A text is over {max} characters: shorten it",
  textsSaved: "Texts saved",
  blockRemoved: "Block deleted",
  undo: "Undo",
  blockActions: "More actions on the block",

  changedTitle: "This template was changed on another device",
  changedBody:
    "Your changes were not saved. Reload to see the new version and lose your changes. Stay here if you want to copy your texts first.",
  reload: "Reload and lose my changes",
  deletedTitle: "This template was deleted on another device",
  deletedBody:
    "Your changes can no longer be saved. Stay here to copy your texts; if you leave, they are lost.",
  backToTemplates: "Back to Tickets and bills",
  stayHere: "Stay here",
};
