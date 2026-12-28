// Shared parts of Impostazioni (page frame, search, selection, save bar,
// delete dialog): keys are read as "settingsUi.<key>"; add every key to both.

export const settingsUiIt = {
  sections: "Sezioni delle impostazioni",
  noPermissionTitle: "Pagina non disponibile per il tuo ruolo",
  noPermissionBody: "Chiedi a chi gestisce il personale di attivare: {permission}",
  loading: "Caricamento…",
};

export const settingsUiEn: typeof settingsUiIt = {
  sections: "Settings sections",
  noPermissionTitle: "Not available for your role",
  noPermissionBody: "Ask whoever manages staff to turn on: {permission}",
  loading: "Loading…",
};
