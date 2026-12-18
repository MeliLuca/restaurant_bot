# Ristampa comande Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ristampare da cassa e telefono una comanda già inviata (copia identica) o singoli piatti, con `RISTAMPA` in cima.

**Architecture:** Server: `src/lib/printing/reprint.ts` (banner bytes, ristampa di un job salvato) + route `POST /api/print/reprint`. Client: helper in `api.ts`, hook condiviso `useReprint`, lista comande condivisa; cassa = voce menù `⋯` + dialog + bottone nella barra selezione; telefono = bottone sotto il conto + bottom sheet (schede Comande / Piatti), varianti A e B.

**Tech Stack:** Next 14, TypeScript, Supabase JS, shadcn (Dialog, Sheet), vitest.

**Spec:** `docs/superpowers/specs/2026-12-18-ristampa-comande-design.md`

## Global Constraints

- Testo banner esatto: `RISTAMPA`.
- Nessuna migrazione. Ristampe = nuovi `print_jobs` con `kind: "comanda"` e `label` che inizia con `RISTAMPA · ` (così la lista le esclude).
- Lista comande: `order_id` = ordine, `kind in ('comanda','cambio_tavolo')`, `status = 'sent'`, label che non inizia con `RISTAMPA`, più recente in alto; mai il campo `payload` lato client.
- Conto, totali e stato righe invariati.
- Testi it + en (`cassa.lines`, `cassa.header`, nuovo `m.reprint*` in `dictionaries.ts`).
- File con modifiche non salvate di un'altra sessione (`ticket-header.tsx`, `ticket-panel.tsx`, `api.ts`, `dictionaries.ts`, `cassa/header.ts`, `layout.ts`): commit dei soli propri hunk (snapshot `git diff` prima di toccarli, indice = file di lavoro meno hunk altrui).
- Verifica su :3001 + stampante finta 127.0.0.1:9101; mai :3000.

## Review Focus

- Ristampa di un job mentre la stampante è ferma: il nuovo job va in coda (`held`) come ogni comanda; toast dice "in coda", non "stampata".
- Job id di un altro ordine / inesistente / non `comanda`: 404, niente stampa.
- Singoli piatti di più stazioni: una comanda per stazione, tutte con banner.
- Selezione cassa con righe non inviate o coperto: "Ristampa" disabilitato se nessuna riga inviata non-coperto.
- Ordine asporto: voce menù e bottone telefono presenti anche lì.

---

### Task 1: Server — banner, ristampa job, route

**Files:**
- Create: `src/lib/printing/reprint.ts`, `src/app/api/print/reprint/route.ts`
- Modify: `src/lib/printing/dispatch.ts` (`dispatchPayloads` accetta `labelPrefix?: string`)
- Test: `src/lib/printing/reprint.test.ts`

**Interfaces:**
- Produces: `export const REPRINT_LABEL = "RISTAMPA"`; `export function reprintBanner(): Buffer` (init, center, size 2×2, bold, invert, riga `RISTAMPA`, reset stile, riga vuota — niente taglio); `export function withReprintBanner(payload: Buffer): Buffer` = `Buffer.concat([reprintBanner(), payload])`; `export async function reprintJob(orderId: string, jobId: string): Promise<DispatchResult | null>` (null = job non trovato/non dell'ordine/kind non comanda|cambio_tavolo; altrimenti `dispatchBuffer(orderId, printer, withReprintBanner(bytes), "comanda", \`RISTAMPA · ${label ?? ""}\`)`).
- Produces: `dispatchPayloads(orderId, payloads, kind, labelPrefix?)` → label = `${labelPrefix}${targetLabel(meta)}`.
- Produces: `POST /api/print/reprint` body `{ orderId: string, jobId: string }` → `{ jobs: DispatchResult[] }` | 404; oppure `{ orderId: string, orderItemIds: string[] }` (≥1) → come `/api/print/order` ma con `ticket.banner = ["RISTAMPA"]` su ogni payload non CASSA e `labelPrefix "RISTAMPA · "`. Altro → 400.

- [ ] **Step 1: Test che falliscono** (`reprint.test.ts`, solo parte pura):
  - `banner bytes contain RISTAMPA and no cut` — `reprintBanner().toString("latin1")` contiene `RISTAMPA`; non contiene `GS V` (`\x1dV`).
  - `withReprintBanner keeps the original bytes at the end` — `withReprintBanner(Buffer.from([1,2,3]))` finisce con `1,2,3` e inizia con `reprintBanner()`.
- [ ] **Step 2:** `npx vitest run src/lib/printing/reprint.test.ts` → FAIL (modulo mancante).
- [ ] **Step 3:** Implementare `reprint.ts`, `labelPrefix` in `dispatch.ts`, route (validazione come `/api/print/order`; ramo items: `loadOrderPrintContext(orderId, orderItemIds)` → `buildProductionPayloads` → banner → `dispatchPayloads(orderId, payloads, "comanda", "RISTAMPA · ")`).
- [ ] **Step 4:** `npx vitest run src/lib/printing` → PASS; `npx tsc --noEmit` pulito.
- [ ] **Step 5: Commit** `feat(stampa): ristampa comande lato server (banner RISTAMPA)`.

### Task 2: Client condiviso — api, hook, lista

**Files:**
- Modify: `src/lib/api.ts` (solo funzioni nuove in fondo)
- Create: `src/hooks/use-reprint.ts`, `src/components/printing/reprint-comande-list.tsx`
- Modify: `src/lib/i18n/dictionaries.ts` (nuove chiavi `reprint.*` it+en, sezione propria)

**Interfaces:**
- Produces (`api.ts`): `export interface SentComanda { id: string; printerName: string; label: string | null; createdAt: string; kind: string }`; `listSentComande(orderId: string): Promise<SentComanda[]>` (query Supabase dei Global Constraints, join `printer:printers(name)`); `reprintComanda(orderId: string, jobId: string): Promise<PrintJobResult[]>`; `reprintOrderItems(orderId: string, orderItemIds: string[]): Promise<PrintJobResult[]>` (stesso tipo risultato usato da `printOrder`/send; riusare il tipo esistente).
- Produces (`use-reprint.ts`): `useReprint(orderId: string | null, opts?: { enabled?: boolean }) → { comande: SentComanda[]; loading: boolean; busy: boolean; reload(): void; reprintJob(id: string): Promise<void>; reprintItems(ids: string[]): Promise<boolean> }` — toast: tutto ok `reprint.done` ("Ristampa inviata a {printers}"); job in coda `reprint.held`; errore `reprint.failed`. Ricarica la lista solo quando `enabled`.
- Produces: `<ReprintComandeList comande busy onReprint={(id) => …} />` — righe `HH:MM · {printerName} · {label}` + bottone `reprint.button` ("Ristampa"); vuoto → `reprint.empty` ("Nessuna comanda stampata per questo conto").

- [ ] **Step 1:** Implementare (nessuna logica pura oltre la query: niente test unit; verifica in Task 5).
- [ ] **Step 2:** `npx tsc --noEmit` + `npx eslint` sui file nuovi → puliti.
- [ ] **Step 3: Commit** `feat(stampa): hook e lista condivisi per la ristampa`.

### Task 3: Cassa

**Files:**
- Modify: `src/components/pos/line-action-bar.tsx` (prop `onReprint?: () => void`, icona `Printer`, label `cassa.lines.reprint`), `src/components/pos/ticket-lines.tsx` (`onReprint` quando `reprintIds.length > 0`: righe `sent` non coperto, come `moveIds` ma anche asporto), `src/components/pos/ticket-header.tsx` (prop `onReprintComande?: () => void`, voce `reprint` con icona `Printer` nel menù tavolo e asporto quando `openOrder`), `src/components/pos/ticket-panel.tsx` (dialog `Dialog` con `ReprintComandeList`, stato open, `useReprint(openOrder?.order.id, { enabled: open })`; ristampa piatti dalla barra), `src/lib/i18n/cassa/lines.ts` + `header.ts` (`reprint`, `reprintComande`, titolo dialog).

- [ ] **Step 1:** Implementare. Ruling già presa: la barra mostra "Ristampa" anche con righe non inviate nella selezione, ristampando solo quelle inviate.
- [ ] **Step 2:** `npx tsc --noEmit`, `npx eslint` file toccati, `npx vitest run` → puliti.
- [ ] **Step 3: Commit** (solo propri hunk) `feat(cassa): ristampa comande e piatti`.

### Task 4: Telefono

**Files:**
- Create: `src/mobile/components/reprint-sheet.tsx` — `ReprintSheet({ orderId, items, open, onClose })`: `Sheet side="bottom"`, schede `Comande` (`ReprintComandeList`) / `Piatti` (righe inviate non coperto con checkbox, bottone `Ristampa ({count})` → `reprintItems`, chiude se ok).
- Modify: `src/mobile/components/bill-view.tsx`, `src/mobile/variants/b/bill/index.tsx` — bottone `Ristampa` (icona `Printer`) sotto il conto, stesso stile del link "Sposta" della variante, visibile se l'ordine ha righe inviate (tavolo e asporto).
- Modify: `src/lib/i18n/dictionaries.ts` (`m.reprint`, `m.reprintComande`, `m.reprintItems`, `m.reprintCount`).

Ruling: il bottone va sotto il conto accanto a "Sposta", non nella barra Pre-conto/+/Paga (piena: tre colonne pensate per il pollice) — costo se sbagliato: spostarlo.

- [ ] **Step 1:** Implementare; righe inviate = stessa fonte che la vista usa per mostrare le righe (`OrderItemWithName`, escluse `is_coperto` e righe annullate se la vista le filtra).
- [ ] **Step 2:** `npx tsc --noEmit`, `npx eslint` → puliti.
- [ ] **Step 3: Commit** (solo propri hunk) `feat(telefono): ristampa comande e piatti`.

### Task 5: Verifica su dev

- [ ] **Step 1:** Stampante finta TCP su 127.0.0.1:9101 (risponde a DLE EOT con `[0x12,0x12]`, salva i byte ricevuti in scratchpad); riga temporanea `printers` "ZZ test ristampa" (CUCINA, attiva) in dev DB; un piatto di prova instradato lì.
- [ ] **Step 2:** :3001 cassa: invia ordine → ⋯ → Ristampa comande → Ristampa: byte ricevuti = `RISTAMPA` + originale; lista non mostra la ristampa. Seleziona riga → Ristampa: comanda con banner e solo quella riga.
- [ ] **Step 3:** :3001 telefono (`/m/o/<id>`, viewport mobile): sheet, entrambe le schede, varianti A e B.
- [ ] **Step 4:** Pulizia: ripristinare instradamento piatto, cancellare la stampante di prova per id (cascade sui job), fermare la stampante finta.
