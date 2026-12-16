# Note rapide per categoria — design (short)

**Intent.** Le note rapide (`line_notes`) oggi compaiono su ogni piatto (12 bottoni anche sulle bibite). Il cameriere deve vedere solo quelle pertinenti alla categoria del piatto: pannello più corto, meno errori.

**Goals.** Associare a ogni nota zero o più categorie; filtrare le note nel pannello variazioni (cassa `VariationDialog`, telefono A `variation-screen`, B/C `variation-sheet`) in base alla categoria della riga.

**Non-goals.** Filtro per singolo piatto; filtro nell'Assistente AI (resta su tutte le note, passo separato).

**Anti-goals.** Note esistenti che spariscono dopo il deploy; nota già sulla riga che scompare dal pannello.

**Approaches.**
1. *Join table `line_note_categories (note_id, category_id)`* — scelto: integrità referenziale, cascade su delete di nota/categoria.
2. Colonna `uuid[]` su `line_notes` — più semplice, ma nessuna FK, categorie eliminate lasciano id orfani.
3. Per-piatto (`menu_item_line_notes`) — troppa configurazione per 300+ piatti.

**Decisioni (utente, 2026-12-16).**
- Una nota → più categorie.
- Nessuna categoria = valida ovunque (default, compatibile con le 12 note attuali).
- Impostazioni → Menù → "Ingredienti e note": tap su una nota apre chip delle categorie; riepilogo sotto ("Pizze, Bruschette" / "Tutte").
- Nel pannello: note della categoria del piatto + note "Tutte". Note già sulla riga ma fuori filtro restano visibili e selezionate.
- Solo dev (:3001) con nuova migration; prod dopo ok.

**Al builder.** `VariationData.quickNotes` diventa lista con `categoryIds`; helper puro `notesForCategory(notes, categoryId, current)` testato; RLS come `line_notes`; aggiungere al seed.sql se necessario; chiavi i18n it+en.
