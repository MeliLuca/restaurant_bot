# Note rapide per categoria — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ogni nota rapida può avere 0..N categorie; il pannello variazioni mostra solo le note della categoria del piatto (+ quelle senza categoria).

**Architecture:** Join table `line_note_categories`. `VariationData` mantiene `quickNotes: string[]` (l'AI resta invariata) e guadagna `noteCategories: Record<string, string[]>` (nome nota → category ids). Un helper puro calcola la lista filtrata; le 6 call site la passano al posto di `variations.quickNotes`. I componenti del pannello NON cambiano.

**Tech Stack:** Next 14, Supabase (Postgres, PostgREST), vitest, i18n in `src/lib/i18n/dictionaries.ts`.

**Spec:** `docs/superpowers/specs/2026-12-16-line-notes-categories-design.md`

## Global Constraints

- Nessuna categoria su una nota = valida ovunque.
- Una nota già sulla riga resta nella lista passata al pannello anche se fuori filtro (altrimenti `splitLineNotes` la classifica come nota personalizzata).
- Solo dev: `./rms` su :3001, DB locale 54322. Mai toccare :3000 / rms_prod.
- Nuove chiavi i18n in `it` E `en`.
- Commit per path esplicito (`git commit -- <files>`): working tree ha modifiche altrui (`ticket-lines.tsx`, `ticket-store.ts`).

## Review Focus

- Categoria eliminata → righe join spariscono (`on delete cascade`); nota rimasta senza categorie torna "Tutte".
- Nota eliminata → join cascade; nessun errore in Impostazioni.
- Riga con nota fuori filtro (es. piatto spostato di categoria) → nota resta selezionata, non diventa "personalizzata". Test in Task 2.
- Piatto senza `category_id` trovato (item non in `items`) → mostra solo note "Tutte". Test in Task 2.
- Ordine note invariato (`sort_order`) dopo il filtro. Test in Task 2.

---

### Task 1: Schema + fetch

**Files:**
- Create: `supabase/migrations/20261216010000_line_note_categories.sql`
- Modify: `src/lib/database.types.ts`, `src/lib/api.ts`, `src/hooks/use-menu-data.ts`, `src/lib/custom-dish/test-fixture.ts`

**Interfaces:**
- Produces: table `line_note_categories(note_id uuid → line_notes on delete cascade, category_id uuid → categories on delete cascade, primary key (note_id, category_id))`; type `LineNoteCategory`; `VariationData.noteCategories: Record<string, string[]>` (key = note name; nota assente o `[]` = tutte).

- [ ] Step 1: Migration as above (no RLS, like `line_notes`). Run `npx supabase migration up` (local) → table exists: `psql -h 127.0.0.1 -p 54322 -U postgres -c '\d line_note_categories'`.
- [ ] Step 2: Add `line_note_categories` Row/Insert/Update to `database.types.ts` + `export type LineNoteCategory`.
- [ ] Step 3: `fetchVariationData`: notes select becomes `name, line_note_categories(category_id)`; build `noteCategories`. `NO_VARIATIONS` and test fixture get `noteCategories: {}`.
- [ ] Step 4: `npx tsc --noEmit` clean; `npm test` passes.
- [ ] Step 5: Commit.

### Task 2: Filter helper

**Files:**
- Modify: `src/lib/pos/variation-selection.ts`
- Test: `src/lib/pos/quick-notes-filter.test.ts`

**Interfaces:**
- Produces: `notesForCategory(quickNotes: string[], noteCategories: Record<string, string[]>, categoryId: string | null | undefined, current?: string[]): string[]`

- [ ] Step 1: Tests:
  - note with no entry / `[]` → always included
  - note with `["pizze"]` → included for `"pizze"`, excluded for `"bibite"`
  - `categoryId` null → only uncategorized notes
  - `current` contains excluded note → included
  - output keeps `quickNotes` order
- [ ] Step 2: Run `npx vitest run src/lib/pos/quick-notes-filter.test.ts` → FAIL.
- [ ] Step 3: Implement (filter over `quickNotes`, keeps order).
- [ ] Step 4: Run → PASS.
- [ ] Step 5: Commit.

### Task 3: Apply at call sites

**Files:** `src/components/pos/ticket-panel.tsx`, `src/mobile/components/order-screen.tsx`, `src/mobile/variants/b/order/index.tsx`, `src/mobile/variants/c/index.tsx`

**Interfaces:** Consumes `notesForCategory`, `VariationData.noteCategories`. Category of a line = `items.find(i => i.id === menuItemId)?.category_id` (ticket-panel: use whatever menu items prop it has; if none, pass `categoryId` from the parent `/pos` page which has `useMenuData`).

- [ ] Step 1: Each edit-line site: `quickNotes={notesForCategory(variations.quickNotes, variations.noteCategories, catOf(editLine.menuItemId), editLine.notes ?? [])}`. Each compose site: same with `catOf(composeItem.id)`, no `current` (`composeItem.category_id` directly).
- [ ] Step 2: `ticket-lines.tsx:284` `hasNotes` (pencil gate) stays on the unfiltered list — do NOT edit that file (uncommitted foreign changes).
- [ ] Step 3: `npx tsc --noEmit`, `npm run lint` clean.
- [ ] Step 4: Commit.

### Task 4: Settings UI

**Files:** `src/lib/settings-api.ts`, `src/components/settings/menu-manager.tsx` (`LineNotesCard`), `src/lib/i18n/dictionaries.ts`

**Interfaces:**
- `fetchLineNotes(): Promise<(LineNote & { category_ids: string[] })[]>` (select `*, line_note_categories(category_id)`, flattened)
- `setLineNoteCategories(noteId: string, categoryIds: string[]): Promise<void>` (delete all for note, then insert)

- [ ] Step 1: API functions.
- [ ] Step 2: `LineNotesCard`: load categories (`fetchCategories`); tapping a note chip expands a panel under the list with category chips (toggle → `setLineNoteCategories`, immediate save, toast). Each note chip shows a small summary: category names joined `, ` or `t("menu.lineNoteAllCategories")`.
- [ ] Step 3: i18n keys it/en: `lineNoteAllCategories` ("Tutte"/"All"), `lineNoteCategoriesHint` ("Mostra solo per queste categorie. Nessuna = tutte."/"Show only for these categories. None = all."), update `lineNotesHelp` mentioning categories.
- [ ] Step 4: tsc + lint + test.
- [ ] Step 5: Commit.

### Task 5: Verify on dev :3001

- [ ] Settings: assign "Con ghiaccio" → Bibite, Long drinks; "Ben cotta" → Pizze.
- [ ] /pos: pencil on a Pizza shows "Ben cotta", not "Con ghiaccio"; on Bibita the reverse; uncategorized notes on both.
- [ ] Phone (/m) A and B: same.
- [ ] Line with "Con ghiaccio" then category of note changed → still shown selected.
- [ ] Reset test associations after.
