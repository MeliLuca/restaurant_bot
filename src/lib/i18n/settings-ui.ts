// Shared parts of Impostazioni (page frame, search, selection, save bar,
// delete dialog): keys are read as "settingsUi.<key>"; add every key to both.

export const settingsUiIt = {
  sections: "Sezioni delle impostazioni",
  noPermissionTitle: "Pagina non disponibile per il tuo ruolo",
  noPermissionBody: "Chiedi a chi gestisce il personale di attivare: {permission}",
  loading: "Caricamento…",
  clearSearch: "Svuota la ricerca",
  shownOfTotal: "{shown} di {total}",
  selectedOne: "{count} selezionato",
  selectedMany: "{count} selezionati",
  clearSelection: "Annulla selezione",
};

export const settingsUiEn: typeof settingsUiIt = {
  sections: "Settings sections",
  noPermissionTitle: "Not available for your role",
  noPermissionBody: "Ask whoever manages staff to turn on: {permission}",
  loading: "Loading…",
  clearSearch: "Clear search",
  shownOfTotal: "{shown} of {total}",
  selectedOne: "{count} selected",
  selectedMany: "{count} selected",
  clearSelection: "Clear selection",
};
