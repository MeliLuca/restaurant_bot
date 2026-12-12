# Variazione sui pezzi già in ordine — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On the phone, a long press on a dish that already has N plain pending pieces varies 1…N of those pieces instead of adding new ones, in two UI versions (V1 stepper, V2 piece checkboxes) chosen per device and measured in the existing UI-test log.

**Architecture:** One pure store action `composeVariation` in `ticket-store.ts` does all the line arithmetic (take from the plain line, merge into an identical line, or add); the three order screens (A, B, C) call it instead of their own `handleCompose`. A shared `PiecePicker` component renders V1 or V2 inside both variation sheets. A new per-device `VarMode` store + header badge mirrors the A/B/C badge, and the UI-test record gains `varMode` and conversion counters.

**Tech Stack:** Next 14, React, zustand (persist), Tailwind, vitest.

**Spec:** `docs/superpowers/specs/2026-12-12-variazione-su-pezzi-design.md`

## Global Constraints

- Only V1 and V2; default `"V1"`; localStorage key `rms-var-mode`.
- Conversion count range is 1…N (never above N); N = quantity of the pending plain line.
- "Plain line" = same `menuItemId`, `modifiers` empty, no `notes`, no `customName`, no `customSpec`, not `priceOverridden` — the exact criterion `addItem` uses today; extract it, never copy it.
- Sent lines, the ticket-sheet "Ingredienti" edit (`setLineModifiers`) and the desktop POS are not touched.
- Quick fix window: 10 s.
- V2 checkboxes ≥ 44 px, all ticked initially, the last ticked one cannot be unticked.
- Every new string in both `it` and `en` (`src/lib/i18n/uiab/index.ts`).
- Dev server is `./rms` on :3001. Never start a second `next dev`; never test on :3000 (production).

## Review Focus

1. Plain line partly converted while an identical varied line already exists → pieces move into that line, total pieces of the dish unchanged.
2. Long press with nothing changed and N > 0 → ticket unchanged (no extra plain piece).
3. Price override in the sheet during conversion → the varied line is `priceOverridden` and never merges with a list-price line.
4. A `−` on the menu row right after a conversion → removes from the plain line first (existing `handleRemove`), and counts one quick fix.
5. Varied line merge compares notes order-insensitively (`["Prima","Ben cotta"]` = `["Ben cotta","Prima"]`).

Each has a test in Task 1 (1, 2, 3, 5) or Task 4 (4).

---

### Task 1: `composeVariation` store action

**Files:**
- Modify: `src/stores/ticket-store.ts` (extract plain-line predicate from `addItem` ~252-265; add action)
- Test: `src/stores/ticket-store.test.ts`

**Interfaces:**
- Produces:
  - `export function isPlainLineOf(l: TicketLine, menuItemId: string): boolean`
  - `export function plainPendingCount(lines: TicketLine[], menuItemId: string): number` (0 when none)
  - `export interface VariationChange { modifiers: SelectedModifier[]; notes: string[]; basePrice: number | null }`
  - store action `composeVariation(item: Pick<MenuItem,"id"|"name"|"price"> & { ingredients?: string | null }, count: number, change: VariationChange): void`

- [ ] **Step 1: Write failing tests** in a new `describe("composeVariation")` block (item `diavola = { id: "m-dia", name: "Diavola", price: 8 }`, modifier `noFunghi = { ingredientId: "fun", name: "Funghi", priceAdjustment: 0, isRemoval: true }`):
  - `"varies 2 of 3 plain pieces"`: 3× `addItem(diavola)`; `composeVariation(diavola, 2, {modifiers:[noFunghi], notes:[], basePrice:null})` → 2 lines, plain stays and varied goes right after: `lines[0]` plain qty 1, `lines[1]` modifiers `[noFunghi]` qty 2; Σ quantity = 3.
  - `"varies all 3: plain line disappears, varied takes its place"`: other line `margherita` added before and after → order is `[margherita, diavola−funghi ×3, margherita2]`.
  - `"merges into an identical varied line"`: plain 3, existing varied (−funghi) qty 1 → `composeVariation(…,2,…)` → plain 1, varied 3, 2 lines.
  - `"notes compare order-insensitively"`: existing varied with notes `["Prima","Ben cotta"]`, change notes `["Ben cotta","Prima"]` → merges.
  - `"nothing changed with plain pieces is a no-op"`: plain 2, change empty → lines deep-equal before.
  - `"nothing changed without plain pieces adds count plain"`: empty ticket, count 2 → one plain line qty 2.
  - `"no plain pieces: adds a varied line of count"`: count 2, `[noFunghi]` → one line qty 2.
  - `"price override never merges with list price"`: existing varied −funghi at list price qty 1; change `basePrice: 6` → separate line, `priceOverridden: true`, `unitPrice: 6`.
  - `"count above N is capped at N"`: plain 2, count 5 → varied qty 2, no plain left, Σ = 2.

- [ ] **Step 2: Run** `npx vitest run src/stores/ticket-store.test.ts` — Expected: FAIL (`composeVariation is not a function`).

- [ ] **Step 3: Implement.** `isPlainLineOf` replaces the inline predicate in `addItem` (with `sameModifiers(l.modifiers, modifiers)` still applied by `addItem` itself for non-empty modifiers — keep `addItem` behaviour identical). `composeVariation`:
  - empty change (`modifiers.length===0 && notes.length===0 && basePrice===null`): plain exists → return `{}`; else add `count` plain pieces (one line, merged as `addItem` would).
  - `taken = plain ? Math.min(count, plain.quantity) : 0`; `added = plain ? 0 : count`.
  - identical target = pending line, same `menuItemId`, not plain, no `customName`/`customSpec`, `sameModifiers`, sorted notes equal, `!!priceOverridden === (basePrice !== null)`, and when overridden `unitPrice === basePrice`.
  - target → `quantity += taken + added`; else new line (`unitPrice: basePrice ?? item.price`, `priceOverridden` only when basePrice non-null) inserted at plain's index if `taken === plain.quantity`, right after plain otherwise, at the end if no plain.
  - plain `quantity -= taken`, removed at 0.

- [ ] **Step 4: Run** same command — Expected: all PASS, including the two existing merging tests.

- [ ] **Step 5: Commit** `feat(pos): composeVariation varies plain pending pieces instead of adding`

---

### Task 2: VarMode store, badge, i18n

**Files:**
- Create: `src/mobile/variants/var-mode-store.ts`, `src/mobile/variants/var-mode-badge.tsx`
- Modify: `src/mobile/components/m-header.tsx:57`, `src/mobile/variants/b/order/header.tsx:62`, `src/lib/i18n/uiab/index.ts`

**Interfaces:**
- Produces: `export type VarMode = "V1" | "V2"`; `ENABLED_VAR_MODES: VarMode[] = ["V1","V2"]`; `useVarModeStore` (persist name `rms-var-mode`, default `"V1"`, `setVarMode`); `useVarMode(): VarMode` (falls back to `"V1"` when the stored one is disabled); `<VarModeBadge />`.
- i18n keys (`uiab.*`): `varLabel` "Variazioni"/"Variations", `varChoose` "Scegli come si variano i pezzi"/"Choose how pieces are varied", `varHint` "Cambia solo la schermata variazioni."/"Only the variations screen changes.", `V1` "Tutte, poi abbassi"/"All, then lower", `V2` "Scegli i pezzi"/"Pick the pieces", `applyTo` "Applica a {count}"/"Apply to {count}", `ofInOrder` "su {total} in ordine"/"of {total} on the order", `piecesOf` "{count} di {total}"/"{count} of {total}", `plain` "normale"/"plain".

- [ ] **Step 1:** Copy `variant-store.ts` / `variant-badge.tsx` structure (same bottom-sheet chooser, badge shows "V1"/"V2" in the same 28 px box); add keys to both `baseIt` and `baseEn`.
- [ ] **Step 2:** Render `<VarModeBadge />` immediately before `<VariantBadge />` in both headers.
- [ ] **Step 3: Run** `npx tsc --noEmit && npx next lint` — Expected: no errors.
- [ ] **Step 4: Commit** `feat(mobile): V1/V2 switch for the variation test`

---

### Task 3: `PiecePicker` and conversion mode in both sheets

**Files:**
- Create: `src/mobile/variants/shared/piece-picker.tsx`
- Modify: `src/mobile/components/variation-screen.tsx` (~69-91, stepper ~313-330, footer ~391-416), `src/mobile/variants/b/order/variation-sheet.tsx` (~46-90, ~498-547)

**Interfaces:**
- Consumes: `useVarMode()` (Task 2), `uiab.*` keys (Task 2).
- Produces:
  - `<PiecePicker total={number} value={number} onChange={(n: number) => void} />` — V1: −/+ stepper clamped 1…total, caption `ofInOrder`; V2: buttons `1…total` (≥ 44 px, wrap), `value` first ones ticked, tap toggles, last ticked not untickable, caption `piecesOf`. Since pieces are identical, V2 state is just the count: tick i → `value+1`, untick → `value-1`.
  - New optional prop on both sheets: `available?: number` (N). When `mode === "add" && available > 0`: quantity starts at `available`; `PiecePicker` replaces the stepper; confirm label `applyTo`; preview line above the button: `{q} × {variation summary}` plus ` · {available-q} × {plain}` when `available - q > 0`. Variation summary = existing modifier labels joined (`− FUNGHI`), notes appended.

- [ ] **Step 1:** Build `PiecePicker`; wire into both sheets behind `available`.
- [ ] **Step 2: Run** `npx tsc --noEmit && npx next lint` — Expected: no errors.
- [ ] **Step 3: Commit** `feat(mobile): pick how many pending pieces a variation applies to (V1/V2)`

---

### Task 4: Screens call `composeVariation`; logging

**Files:**
- Modify: `src/mobile/components/order-screen.tsx` (`handleCompose` 208-232, `handleRemove` 195-204, sheet 444-455, edit 386-389), `src/mobile/variants/b/order/index.tsx` (same spots), `src/mobile/variants/c/index.tsx` (same spots)
- Modify: `src/lib/ui-test/record.ts`, `src/mobile/variants/ui-test.ts`, `src/app/api/ui-test/route.ts` only if it validates by field list
- Test: `src/lib/ui-test/record.test.ts`

**Interfaces:**
- Consumes: `composeVariation`, `plainPendingCount` (Task 1); `useVarMode` (Task 2); `available` prop (Task 3).
- Produces:
  - `UiTestEvent` gains `"conversion" | "quickFix"`.
  - `UiTestRecord` gains `varMode: "V1" | "V2"`, `conversions: number`, `conversionMs: number` (sum, open → confirm), `quickFixes: number`; `buildUiTestRecord` input gains `varMode` and `conversionMs`; `switched` also true when varMode changed in the round. `isUiTestRecord` validates the four fields.
  - `useUiTestRun` returns also `conversion(ms: number)`, `armQuickFix(menuItemId: string)`, `checkQuickFix(menuItemId: string)` (marks `quickFix` once if within 10 s of the last arm for that dish, then disarms).

- [ ] **Step 1: Write failing tests** in `record.test.ts`: `"counts conversions and quick fixes"` (events `["conversion","conversion","quickFix"]`, `conversionMs: 4200`, `varMode: "V2"` → `conversions 2, quickFixes 1, conversionMs 4200, varMode "V2"`); `"rejects a record with an unknown varMode"` (`varMode: "V3"` → `isUiTestRecord` false).
- [ ] **Step 2: Run** `npx vitest run src/lib/ui-test/record.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** record + hook changes (run stores `varModes: VarMode[]` and `conversionMs` next to `variants`).
- [ ] **Step 4: Run** same command — Expected: PASS.
- [ ] **Step 5:** In each of the three screens: pass `available={plainPendingCount(lines, composeItem.id)}` to the sheet; record open time when the long press opens it; `handleCompose` → `composeVariation(itemWithLabel, quantity, {modifiers, notes, basePrice})`, then if `available > 0` and the change is not empty: `conversion(Date.now() - openedAt)` and `armQuickFix(item.id)`. `handleRemove` and the ticket-sheet `onEditModifiers` call `checkQuickFix(menuItemId)` first.
- [ ] **Step 6: Run** `npx vitest run && npx tsc --noEmit && npx next lint` — Expected: all green.
- [ ] **Step 7: Commit** `feat(mobile): long press varies pending pieces on A/B/C, logged per V1/V2`

---

### Task 5: Verify on dev (:3001)

- [ ] **Step 1:** Preview `http://localhost:3001` at mobile size (375×812), open a table, layout A, V1: + ×3 Tegamino Diavola → long press → stepper shows 3 "su 3 in ordine" → lower to 2, remove funghi → preview `2 × − FUNGHI · 1 × normale` → "Applica a 2" → ticket shows 2 varied + 1 plain, menu counter 3.
- [ ] **Step 2:** Switch badge to V2, repeat with checkboxes; untick to 2; last checkbox cannot be unticked.
- [ ] **Step 3:** Repeat once on layouts B and C.
- [ ] **Step 4:** Send the round; `tail -1 .rms/ui-ab-dev.jsonl` shows `varMode`, `conversions: 1`, `conversionMs > 0`.
- [ ] **Step 5:** Screenshot V1 and V2 sheets for the user. Reset viewport to desktop.
