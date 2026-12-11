# Test A/B/C UI mobile — piano di implementazione

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement your task. Steps use checkbox (`- [ ]`) syntax.

**Goal:** tre varianti (A attuale, B Compatta, C Veloce) della presa ordine al tavolo e due del conto, selezionabili a mano per dispositivo, stessi dati, misurazione su file.

**Architecture:** la base aggiunge uno store di variante (zustand persist), un'etichetta selettore in `MHeader`, componenti "switch" che scelgono la variante per le pagine ordine tavolo e conto, uno slot centrale nella barra tab, e un hook di misurazione che a ogni invio scrive una riga JSON via `/api/ui-test`. B e C copiano il componente di A e cambiano solo la presentazione, nelle proprie cartelle.

**Tech Stack:** Next 14 app router, React, zustand, Tailwind, vitest, lucide-react, sonner.

**Spec:** `docs/superpowers/specs/2026-12-11-mobile-ui-ab-design.md`

## Global Constraints

- Mai scrivere su :3000 o sul DB 553xx (produzione). Prove su dev :3001.
- Stessi hook dati per tutte le varianti: `useOpenOrder`, `useOrderActions`, `useTicketStore`, `useMenuData`, `useMenuSearch`, `useBill`, `useBillTarget`. Nessuna nuova scrittura su DB.
- Coperti: rispettare `needsCovers`/`loaded` esattamente come A (copiare quella logica, non reinventarla).
- Testi nuovi in it **e** en, nel file i18n del proprio agente.
- Larghezza 360–480 px; tastiera Android aperta (usare `useKeyboardInset` come A); bersagli 44–48 px.
- Ogni agente modifica **solo** i file della propria cartella e del proprio file i18n. Nessun altro file.
- Ogni variante chiama `useUiTestRun` negli stessi punti di A (vedi Interfacce).

## Review Focus

1. Cambio variante a metà ordine → le righe in carrello restano (stesso `useTicketStore`), la misurazione segna `switched: true`.
2. Tavolo mai aperto (coperti non dati) in B/C → stesso prompt coperti di A, nessun invio senza coperti.
3. Nota libera con tastiera aperta su 411×731 → il testo scritto resta visibile.
4. "Ordina veloce" con nome inesistente o sottotavolo "102/1" → messaggio / navigazione corretta.
5. Utente senza `take_orders` in B/C → stessa schermata "nessun accesso" di A.

## Interfacce condivise (prodotte da `ui-ab/base`)

```ts
// src/mobile/variants/variant-store.ts
export type UiVariant = "A" | "B" | "C";
export const ENABLED_VARIANTS: UiVariant[];           // solo l'integrazione lo modifica
export function useUiVariant(): UiVariant;            // variante attiva (A se disabilitata)
export const useUiVariantStore;                       // { variant, setVariant }

// src/mobile/variants/ui-test.ts
export type UiTestEvent = "variation" | "listRemove" | "search";
export function useUiTestRun(screen: "order", table: string | null):
  { mark(e: UiTestEvent): void; finish(lineCount: number): void };
// start = mount; finish() su invio riuscito → POST /api/ui-test

// Stub che ogni agente SOSTITUISCE (un solo proprietario ciascuno):
// src/mobile/variants/b/order/index.tsx   export function OrderScreenB(p: { target: OrderTarget })
// src/mobile/variants/b/bill/index.tsx    export function BillViewB(p: { orderId: string })
// src/mobile/variants/c/index.tsx         export function OrderScreenC(p: { target: OrderTarget })
// src/mobile/variants/shared/quick-order/index.tsx
//                                         export const QuickOrderTab: React.ComponentType | null
//   (null → la barra mostra il Menù; un componente → occupa lo slot centrale in B e C.
//    Il componente rende il proprio bottone "pillola" ambra, stesse dimensioni del Menù.)
// i18n: src/lib/i18n/uiab/{b-order,b-bill,c,quick}.ts → export const it = {...}; export const en: typeof it
//   raggiungibili come t("uiab.bOrder.x"), t("uiab.bBill.x"), t("uiab.c.x"), t("uiab.quick.x")
```

`OrderTarget` è esportato da `src/mobile/components/order-screen.tsx`.

---

### Task 0 (sessione principale): `ui-ab/base`

- [ ] Store + `VariantBadge` (in `MHeader`, dopo `action`) con scelta A/B/C in un piccolo pannello.
- [ ] `OrderScreenSwitch` (usato da `/m/t/[tableId]/order`) e `BillViewSwitch` (usato da `/m/o/[orderId]`, C → `BillViewB`). Asporto resta su A.
- [ ] Barra tab: in B/C, se `QuickOrderTab` non è null, prende lo slot centrale al posto del Menù; lista tavoli in B/C mostra icona Menù nell'intestazione.
- [ ] `useUiTestRun` + `buildUiTestRecord` (test vitest) + `POST /api/ui-test` che accoda a `.rms/ui-ab-{prod|dev}.jsonl`.
- [ ] Chiamate di misura in A (`order-screen.tsx`): `mark("variation")` all'apertura variazioni (modifica e tocco lungo), `mark("listRemove")` in `handleRemove`, `mark("search")` alla prima query non vuota, `finish(righe)` dopo `send()` ok.
- [ ] Stub + i18n vuoti; `npx tsc --noEmit`, `npm run lint`, `npm test`; commit.

### Task 1 (agente): `ui-ab/b-order` — Ordine B "Compatta"
### Task 2 (agente): `ui-ab/b-bill` — Conto B
### Task 3 (agente): `ui-ab/c-order` — Ordine C "Veloce"
### Task 4 (agente): `ui-ab/quick-order` — Ordina veloce

I brief completi degli agenti 1–4 stanno nei prompt di lancio; i requisiti visivi sono nella sezione "Le varianti" dello spec. Ogni agente chiude con: `npx tsc --noEmit` pulito, `npm run lint` pulito, `npm test` verde, commit sul proprio branch.

### Task 5 (sessione principale): integrazione `ui-ab/main`

- [ ] Merge 1–4, collegare il pannello variazioni di B anche a C se pronto, `ENABLED_VARIANTS` = varianti verificate.
- [ ] typecheck, lint, test, `next build`.
- [ ] Prova su dev :3001 dal OnePlus (A, B, C: apri tavolo, coperti, aggiungi, variazione+nota, invia; conto; Ordina veloce; cambio a metà ordine; riga in `.rms/ui-ab-dev.jsonl`).
- [ ] Merge in `dev`; deploy in produzione solo con OK dell'utente.
