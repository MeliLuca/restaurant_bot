# Impostazioni, fase 1 (base comune) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tutte le sottopagine di Impostazioni con la stessa struttura allineata a sinistra, chip raggruppate, permessi separati per Asporto e Moduli, e i componenti condivisi che le sessioni di fase 2 useranno.

**Architecture:** Un elenco puro (`src/lib/settings/sections.ts`) dice quale permesso apre quale pagina e guida chip e blocco. Un componente `SettingsPage` contiene titolo, chip e stati comuni; ogni `page.tsx` gli passa solo dati e contenuto. I componenti condivisi stanno in `src/components/settings/shared/`.

**Tech Stack:** Next 14.2 (App Router), React 18, TypeScript, Supabase, Tailwind, Radix, vitest 1.6 (ambiente node, solo `*.test.ts`: la logica va in funzioni pure, i componenti si verificano nel browser).

**Spec:** `docs/superpowers/specs/2026-12-28-impostazioni-usabilita-design.md`

Le pagine della fase 2 hanno un piano proprio, scritto nella loro sessione dalla stessa spec.

## Global Constraints

- Lavorare in un worktree su `feat/impostazioni-base`, da `dev`. Il checkout principale contiene modifiche di altre sessioni: non toccarle.
- Mai :3000 (produzione). Server di prova su :3002 con `RMS_DIST_DIR=.next-prod-imp`; ripristinare `tsconfig.json` dopo, perché Next vi aggiunge la cartella.
- Database dev: porta 54322. La 55322 è produzione.
- Bordo sinistro identico ovunque: nessun `mx-auto` nelle pagine di Impostazioni.
- Larghezze: contenuto normale `max-w-3xl`; largo `max-w-7xl` per Mappe e Stampa; chip sempre `max-w-3xl`.
- Pulsanti e chip alti almeno 44 px (`h-11`).
- Ogni testo in `it` e `en`, in `src/lib/i18n/settings-ui.ts`. Nessun testo fisso nei componenti.
- Gli editor a tutto schermo (`floor-maps/[id]/*`, `print-templates/[id]`) restano fuori da `SettingsPage`. Nessun `src/app/settings/layout.tsx`.
- Non modificare `TableRow` in `tables-manager.tsx`.
- Skill `ux-review` prima di toccare un `.tsx` e prima di chiudere.

## Review Focus

- Ruolo con il solo `edit_print_texts`: la chip Stampa deve portarlo ai Testi, non a una pagina bloccata (Task 1).
- Ruolo senza permessi di gestione: vede solo Generale, senza linee di gruppo (Task 1).
- Pagina interna (`/settings/print-templates/abc`): resta attiva la chip Stampa, e `/settings` non risulta attiva ovunque (Task 1).
- Selezione fatta, poi filtro cambiato: gli elementi selezionati e non visibili restano selezionati e contati (Task 4).
- Ricerca di sola punteggiatura o spazi: mostra tutto, non una lista vuota (Task 4).

---

### Task 1: Elenco delle sezioni e permessi nuovi

**Files:**
- Create: `src/lib/settings/sections.ts`, `supabase/migrations/20261228000000_settings_permissions.sql`
- Modify: `src/lib/auth/permissions.ts`, `src/lib/i18n/dictionaries.ts` (blocco `perm`, it + en), `supabase/seed.sql` (ruolo Admin)
- Test: `src/lib/settings/sections.test.ts`

**Interfaces — Produces:**
```ts
export type SectionId = "general" | "staff" | "print" | "menu" | "availability"
  | "takeaway" | "qr" | "tables" | "maps" | "modules";
export type PageAccess = { href: string; anyOf: Permission[] }; // [] = tutti
export type SettingsSection = { id: SectionId; labelKey: TranslationKey; pages: PageAccess[] };
export const SETTINGS_GROUPS: { id: "venue" | "menu" | "floor"; sections: SettingsSection[] }[];
export function canOpen(page: PageAccess, permissions: string[]): boolean;
export function visibleGroups(permissions: string[]):
  { id: string; sections: { id: SectionId; labelKey: TranslationKey; href: string }[] }[];
export function activeSection(pathname: string): SectionId | null;
export function pageAccess(pathname: string): PageAccess | null;
```
`href` di una sezione visibile = prima pagina che l'utente può aprire. `activeSection` e `pageAccess` scelgono il prefisso più lungo che finisce su un confine `/`; `/settings` vale solo se identico.

Contenuto, in quest'ordine:

| Gruppo | Sezione | Pagine e permessi |
|---|---|---|
| venue | general | `/settings` tutti |
| | staff | `/settings/staff` `manage_staff` |
| | print | `/settings/printers` `manage_printers`; `/settings/print-templates` `manage_printers`; `/settings/print-texts` `edit_print_texts`, `manage_printers` |
| menu | menu | `/settings/menu` `manage_menu` |
| | availability | `/settings/availability` `manage_availability` |
| | takeaway | `/settings/takeaway` `manage_takeaway` |
| | qr | `/settings/qr-ordering` `manage_qr_ordering` |
| floor | tables | `/settings/tables` `manage_floor` |
| | maps | `/settings/floor-maps` `manage_floor` |
| | modules | `/settings/modules` `manage_modules` |

- [x] **Step 1: Test che fallisce**

```ts
const ids = (p: string[]) => visibleGroups(p).map((g) => g.sections.map((s) => s.id));

it("nessun permesso: solo Generale, gruppi vuoti esclusi", () => {
  expect(ids([])).toEqual([["general"]]);
});
it("ordine completo per l'amministratore", () => {
  expect(ids(PERMISSIONS.map((p) => p.key))).toEqual([
    ["general", "staff", "print"],
    ["menu", "availability", "takeaway", "qr"],
    ["tables", "maps", "modules"],
  ]);
});
it("solo testi di stampa: Stampa porta ai Testi", () => {
  const print = visibleGroups(["edit_print_texts"])[0].sections.find((s) => s.id === "print");
  expect(print?.href).toBe("/settings/print-texts");
});
it("menù e sala non aprono più Asporto e Moduli", () => {
  expect(ids(["manage_menu"])).toEqual([["general"], ["menu"]]);
  expect(ids(["manage_floor"])).toEqual([["general"], ["tables", "maps"]]);
});
it("sezione attiva", () => {
  expect(activeSection("/settings")).toBe("general");
  expect(activeSection("/settings/print-templates/abc")).toBe("print");
  expect(activeSection("/settings/menu")).toBe("menu");
  expect(activeSection("/settings/menuX")).toBeNull();
});
```

- [x] **Step 2:** `npx vitest run src/lib/settings/sections.test.ts` → FAIL, modulo mancante.
- [x] **Step 3: Implementare** `sections.ts`, le due chiavi in `PERMISSIONS` e i testi `perm`:

| Chiave | it | en |
|---|---|---|
| `manage_takeaway` | Gestisci asporto: "Imposta fasce orarie e limiti per categoria" | Manage take-away: "Set time slots and category limits" |
| `manage_modules` | Gestisci moduli: "Accendi, spegni e imposta i moduli come Gestione Sala Smart" | Manage modules: "Switch modules such as Gestione Sala Smart on or off and set them up" |

`sections.ts` usa come `labelKey` le chiavi `settings.nav*` esistenti e `qr.settings.nav`; aggiungere in `settings`: `navStaff` ("Personale e ruoli" / "Staff & roles") e `navPrint` ("Stampa" / "Printing").

- [x] **Step 4: Migrazione**, ripetibile, solo aggiunte:

```sql
update roles set permissions = permissions || 'manage_takeaway'::text
where 'manage_menu' = any (permissions) and not ('manage_takeaway' = any (permissions));
update roles set permissions = permissions || 'manage_modules'::text
where 'manage_floor' = any (permissions) and not ('manage_modules' = any (permissions));
```
Aggiungere le due chiavi anche al ruolo Admin in `seed.sql`.

- [x] **Step 5: Applicare su dev e controllare.** Salvare prima `select name, permissions from roles` nella cartella di lavoro temporanea, poi eseguire il file due volte con `psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -f <file>` e registrarlo con `npx supabase migration repair --local --status applied 20261228000000`. Atteso: seconda esecuzione `UPDATE 0`; solo Admin cambia, con due chiavi in più.
- [x] **Step 6:** `npx vitest run src/lib/settings` → PASS. Commit `feat(impostazioni): elenco sezioni e permessi per asporto e moduli`.

### Task 2: Struttura comune e chip

**Files:**
- Create: `src/components/settings/shared/settings-page.tsx`, `src/lib/i18n/settings-ui.ts`
- Modify: `src/components/settings/settings-nav.tsx`, `src/lib/i18n/dictionaries.ts` (monta `settingsUi`)

**Interfaces — Consumes:** `visibleGroups`, `activeSection`, `pageAccess`, `canOpen` (Task 1).

**Produces:**
```ts
export function SettingsPage(props: {
  width?: "normal" | "wide";       // default "normal"
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  children: React.ReactNode;       // non montato se bloccato, in errore o in caricamento
}): JSX.Element;
```
Priorità: permesso mancante, errore, caricamento, contenuto. Il permesso si ricava da `usePathname()`.

- [x] **Step 1: Testi** `settingsUi`: `noPermissionTitle` "Pagina non disponibile per il tuo ruolo" / "Not available for your role"; `noPermissionBody` "Chiedi a chi gestisce il personale di attivare: {permission}" / "Ask whoever manages staff to turn on: {permission}" (nomi da `perm.<chiave>.label`, uniti con virgola).
- [x] **Step 2: `SettingsNav`.** Un contenitore `flex flex-wrap` per gruppo. La linea è il bordo sinistro del gruppo; il contenitore esterno ha `overflow-hidden` e il margine negativo pari allo spazio del bordo, così la linea del primo gruppo di ogni riga viene tagliata e non resta mai sola. `aria-current="page"` sulla chip attiva. Lasciare spazio all'anello di focus perché `overflow-hidden` non lo tagli.
- [x] **Step 3: `SettingsPage`.** Contenitore `flex flex-col gap-6 p-4 sm:p-6`, `h1` `text-2xl font-semibold`, chip in `max-w-3xl`, contenuto nella larghezza scelta. Errore: icona, messaggio, "Riprova". Caricamento: blocco `h-64 animate-pulse`.
- [x] **Step 4:** `npx tsc --noEmit` e `npm run lint` → nessun errore nuovo. Commit `feat(impostazioni): struttura comune e chip raggruppate`.

### Task 3: Tutte le pagine sulla struttura comune

**Files:**
- Modify: le 11 `page.tsx` sotto `src/app/settings/` (non quelle con `[id]`)
- Create: `src/app/settings/staff/page.tsx`, `src/components/settings/print-tabs.tsx`

**Interfaces — Consumes:** `SettingsPage` (Task 2), `visibleGroups`, `canOpen`, `SETTINGS_GROUPS` (Task 1). **Produces:** `PrintTabs(): JSX.Element`, schede collegate alle pagine di stampa che l'utente può aprire; con una sola pagina non mostra nulla.

- [x] **Step 1:** Convertire ogni pagina: via titolo, chip, scheda di permesso, errore e caricamento propri. `width="wide"` solo per `floor-maps`, `print-templates`, `print-texts`. Ordini QR passa da `max-w-4xl` a normale. `takeaway` carica i dati con `manage_takeaway`, `modules` con `manage_modules`.
- [x] **Step 2:** Spostare `UsersManager`, `RolesManager` e il loro caricamento da `/settings` a `/settings/staff`. In Generale restano Lingua, Interfaccia, Accesso.
- [x] **Step 3:** `PrintTabs` in cima a `printers`, `print-templates`, `print-texts`. È provvisoria a tre voci: la sessione Stampa la porta a due.
- [x] **Step 4:** `grep -rn "mx-auto\|<h1\|SettingsNav" src/app/settings` → nessun risultato fuori dalle pagine con `[id]`. Togliere i testi `*RequiresPerm`, `needsPermission`, `noPermission` solo dove `grep` non trova più usi.
- [x] **Step 5: Browser**, server su :3002, a 1440, 1024 e 375 px, su tutte le 12 pagine. Atteso: stessa `x` di `h1` e della prima chip in ogni pagina alla stessa larghezza; nessuno scorrimento orizzontale; al massimo due righe di chip a 1024 px.
- [x] **Step 6:** `npm run test && npm run lint && npx tsc --noEmit` → PASS. Commit `feat(impostazioni): tutte le pagine allineate, Personale e ruoli separata`.

### Task 4: Ricerca e selezione multipla

**Files:**
- Create: `src/lib/settings/list.ts`, `src/components/settings/shared/list-search.tsx`, `src/components/settings/shared/selection-bar.tsx`
- Test: `src/lib/settings/list.test.ts`

**Interfaces — Produces:**
```ts
export function filterByText<T>(items: T[], query: string, text: (item: T) => string): T[];
export function toggleOne(selected: ReadonlySet<string>, id: string): Set<string>;
export function toggleAllShown(selected: ReadonlySet<string>, shown: string[]): Set<string>;
export function ListSearch(p: { value: string; onChange: (v: string) => void;
  placeholder: string; shown: number; total: number; children?: ReactNode /* filtri */ }): JSX.Element;
export function SelectionBar(p: { count: number; onClear: () => void;
  children: ReactNode /* azioni */ }): JSX.Element | null; // null se count è 0
```
`filterByText`: ogni parola cercata deve comparire nel testo, entrambi passati da `normalize` (`@/lib/menu-search`). `toggleAllShown`: se tutti i visibili sono già selezionati li toglie, altrimenti li aggiunge; gli altri non cambiano.

- [x] **Step 1: Test che fallisce**

```ts
const rows = ["Caffè", "Prosciutto cotto", "Prosciutto crudo"];
const find = (q: string) => filterByText(rows, q, (r) => r);

it("ignora accenti, maiuscole e ordine delle parole", () => {
  expect(find("CAFFE")).toEqual(["Caffè"]);
  expect(find("crudo pros")).toEqual(["Prosciutto crudo"]);
});
it("ricerca vuota o di sola punteggiatura: tutto", () => {
  expect(find("  ")).toEqual(rows);
  expect(find("—")).toEqual(rows);
});
it("seleziona tutti agisce solo sui visibili", () => {
  expect([...toggleAllShown(new Set(["x"]), ["a", "b"])].sort()).toEqual(["a", "b", "x"]);
  expect([...toggleAllShown(new Set(["x", "a", "b"]), ["a", "b"])]).toEqual(["x"]);
  expect([...toggleAllShown(new Set(["x"]), [])]).toEqual(["x"]);
});
it("toggleOne non modifica l'originale", () => {
  const s = new Set(["a"]);
  expect([...toggleOne(s, "a")]).toEqual([]);
  expect([...s]).toEqual(["a"]);
});
```

- [x] **Step 2:** `npx vitest run src/lib/settings/list.test.ts` → FAIL. **Step 3:** implementare le funzioni. **Step 4:** → PASS.
- [x] **Step 5: Componenti.** `ListSearch`: lente, X per svuotare, "{shown} di {total}" in `aria-live="polite"`; Esc svuota. `SelectionBar`: "{count} selezionati", azioni, "Annulla selezione"; resta visibile in alto durante lo scorrimento.
- [x] **Step 6:** Lint e tipi puliti. Commit `feat(impostazioni): ricerca e selezione condivise`.

### Task 5: Salvataggio, uscita ed eliminazione

**Files:**
- Create: `src/components/settings/shared/save-bar.tsx`, `src/components/settings/shared/confirm-delete-dialog.tsx`, `src/components/settings/shared/use-unsaved-guard.tsx`
- Modify: `menu-manager.tsx`, `smart-floor-module.tsx`, `tables-manager.tsx`, `roles-manager.tsx` (in `src/components/settings/`)

**Interfaces — Produces:**
```ts
export function SaveBar(p: { dirty: boolean; busy: boolean; problem?: string | null;
  onDiscard: () => void; onSave: () => void }): JSX.Element | null;
export function ConfirmDeleteDialog(p: { open: boolean; title: string; confirmLabel: string;
  busy: boolean; onClose: () => void; onConfirm: () => Promise<void> | void;
  children?: ReactNode /* effetto */ }): JSX.Element;
export function useUnsavedGuard(dirty: boolean): {
  confirmLeave: (go: () => void) => void; // va subito se non ci sono modifiche
  dialog: ReactNode;                      // la pagina lo mostra una volta
};
```

- [x] **Step 1: `ConfirmDeleteDialog`**, estratta da `menu-manager.tsx`. Titolo e pulsante specifici ("Elimina tavolo 12"), fuoco iniziale su Annulla, il titolo resta durante la chiusura. Sostituire la versione locale.
- [x] **Step 2: Conferma dove oggi manca:** tavolo ed etichetta, categoria, ruolo. L'etichetta dice da quanti tavoli sparisce. Per un ruolo assegnato resta l'errore di oggi, prima della finestra.
- [x] **Step 3: `SaveBar`**, estratta da `smart-floor-module.tsx`, che ora la usa. `problem` disabilita Salva e prende il posto di "Modifiche non salvate".
- [x] **Step 4: `useUnsavedGuard`.** Con `dirty`: `beforeunload`, più un ascoltatore di clic in fase di cattura su `document` per i link interni (`a[href^="/"]`, clic sinistro senza tasti speciali, senza `target`), che ferma il clic, apre la finestra e su conferma usa `router.push`. Pulsanti "Resta" e "Esci senza salvare". Usarlo in `smart-floor-module.tsx`. Limite noto, da scrivere nel commento: Next 14 non permette di fermare il tasto indietro del browser.
- [x] **Step 5: Browser.** Cambiare un tempo in Moduli: la barra appare; clic su una chip chiede conferma; "Resta" conserva il valore; "Esci" cambia pagina. Annullare l'eliminazione di un tavolo non lo tocca. Creare un tavolo `ZZ prova` ed eliminarlo: sparisce solo quello.
- [x] **Step 6:** Lint, tipi e test. Commit `feat(impostazioni): conferma eliminazioni, barra di salvataggio e avviso di uscita`.

### Task 6: Verifica finale

- [x] **Step 1: Ruoli.** Creare in dev i ruoli di prova "solo testi stampa", "solo asporto", "nessuna gestione" con un utente ciascuno. Per ognuno e per Admin: chip visibili come da Task 1, e messaggio comune aprendo a mano gli indirizzi vietati. Eliminare poi utenti e ruoli di prova.
- [x] **Step 2:** Checklist `ux-review` su tutti i `.tsx` toccati; correggere le violazioni.
- [x] **Step 3:** `npm run test && npm run lint && npm run build` → PASS. Controllare che `tsconfig.json` non sia cambiato.
- [x] **Step 4:** Revisione indipendente di tutto il ramo e correzione dei problemi reali. Le sessioni di fase 2 partono solo dopo.

## Esecuzione

Le sessioni di fase 2 le avvia la sessione principale, non chi esegue questo piano. Nessun piano lungo per la fase 2: spec approvata e breve lista di controllo.

| Fase | File propri (`src/components/settings/`) | Modello | Effort |
|---|---|---|---|
| 1. Base comune | questo piano | Opus | high |
| 2a. Tavoli, Disponibilità, Asporto | `tables-manager.tsx` (non `TableRow`), `availability-board.tsx`, `takeaway-manager.tsx` | Sonnet | medium |
| 2b. Personale, Generale, Moduli, Menù | `users-manager.tsx`, `roles-manager.tsx`, `ui-mode-card.tsx`, `smart-floor-module.tsx`, `ai-module.tsx`, `menu-manager.tsx` | Sonnet | high |
| 2c. Stampa | `printers-manager.tsx`, `print-*.tsx` | Opus | high |
| 3. Unione, Ordini QR, Mappe, verifica completa | sessione principale | Opus | high |

`ModuleSwitch` e `NumberField` in `smart-floor-module.tsx` sono usati anche da Ordini QR e AI: la 2b ne conserva nome e proprietà.
