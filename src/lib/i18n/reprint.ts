// Ristampa comande (2026-12-18): keys are read as "reprint.<key>"; add every
// key to both it and en.

export const reprintIt = {
  menuItem: "Ristampa comande",
  title: "Ristampa comande",
  description: "Esce lo stesso biglietto, con RISTAMPA in cima.",
  button: "Ristampa",
  buttonCount: "Ristampa ({count})",
  empty: "Nessuna comanda stampata per questo conto",
  loading: "Caricamento…",
  tabComande: "Comande",
  tabItems: "Piatti",
  itemsHint: "Scegli i piatti da ristampare",
  noItems: "Nessun piatto inviato",
  done: "Ristampa inviata a {printers}",
  held: "Ristampa in coda per {printers}: uscirà quando la stampante riparte",
  failed: "Ristampa non riuscita",
};

export const reprintEn: typeof reprintIt = {
  menuItem: "Reprint comande",
  title: "Reprint comande",
  description: "The same slip prints again, with RISTAMPA on top.",
  button: "Reprint",
  buttonCount: "Reprint ({count})",
  empty: "No comanda printed for this bill",
  loading: "Loading…",
  tabComande: "Comande",
  tabItems: "Dishes",
  itemsHint: "Pick the dishes to reprint",
  noItems: "No dish sent yet",
  done: "Reprint sent to {printers}",
  held: "Reprint queued for {printers}: it prints once the printer is back",
  failed: "Reprint failed",
};
