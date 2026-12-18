# Una riga per pezzo — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On the phone, every + adds its own one-piece row (coperto excepted), a long press only edits variations (last piece of that dish from the menu, the touched row from the review), and a row's + in the review repeats that row; the V1/V2 test is removed.

**Architecture:** Two new ticket-store actions (`addPiece`, `repeatLine`) plus a pure selector `lastLineOf`; the desktop `/pos` keeps `addItem` (merging) untouched. The three phone order screens (A `order-screen.tsx`, B `variants/b/order/index.tsx`, C `variants/c/index.tsx`) drop the long-press "add" sheet and open the existing "edit" sheet on a line. The two review sheets get long press + Ripeti. V1/V2 code goes.

**Tech Stack:** Next 14, React, zustand, sonner, vitest.

**Spec:** `docs/superpowers/specs/2026-12-18-una-riga-per-pezzo-design.md`

## Global Constraints

- Every + on the phone creates a new row of quantity 1, for every product; **only exception: the coperto** (`TicketLine.coperto === true`), which stays one row with a quantity.
- Long press never adds or removes pieces.
- Desktop cassa (`src/app/pos/**`, `src/components/pos/**`) unchanged: `addItem` keeps merging.
- No merge of identical rows before send.
- Menu long press on a dish not on the order: no sheet, toast "Aggiungi prima con +" (EN "Add it with + first"), 2 s.
- Variation sheet confirm label: "Salva" (existing `common.save`, edit mode).
- Shared checkout with other sessions' uncommitted work: **never** `git add -A`/`.`; commit by path (`git commit -- <paths>`); if a file you touch also holds someone else's uncommitted hunks, stage only yours.
- Before editing any `.tsx`: run the `ux-review` skill checklist on it (project rule, `CLAUDE.md`).
- Dev server `./rms` on :3001; never start `next dev`; never test on :3000; never send a round on dev (it prints to the real printer).

## Review Focus

1. A row restored from Pausa/draft with quantity > 1 → shown as is; its + adds one copy row of quantity 1, never bumps the old row. (Task 1 test `"repeatLine copies one piece of a multi-piece row"`.)
2. Coperto row in the review: + raises its quantity, never creates a second coperto row. (Task 3 manual check, step 5.)
3. Menu long press when the dish's last row is a su misura / fuori menù row → edits that last row (same gate `canEditLine`); no crash when the gate is false → toast-free no-op. (Task 2 test `"lastLineOf returns the newest row of the dish"`.)
4. Desktop `/pos` taps still merge into one row. (Existing test `"plain taps of the same dish still merge"` must stay green.)
5. Menu − after variations: removes the newest **plain** row (`lineToDecrement`), never a varied one when a plain exists. (Existing tests stay green.)

---

### Task 1: Store actions `addPiece`, `repeatLine`, `lastLineOf`; drop `composeVariation`

**Files:**
- Modify: `src/stores/ticket-store.ts`
- Test: `src/stores/ticket-store.test.ts`

**Interfaces:**
- Produces:
  - action `addPiece(item: Pick<MenuItem,"id"|"name"|"price"> & { ingredients?: string | null }): void` — appends a new line, `quantity: 1`, `modifiers: []`, never merges.
  - action `repeatLine(lineId: string): void` — inserts right after `lineId` a copy (new `lineId`, `quantity: 1`, same `menuItemId/name/ingredients/unitPrice/modifiers/notes/priceOverridden/customName/customSpec`); for a `coperto` line it does `quantity + 1` on that line instead.
  - `export function lastLineOf(lines: TicketLine[], menuItemId: string): TicketLine | undefined` — last line of that dish in list order.
  - Removed: `composeVariation`, `VariationChange`, `plainPendingCount` (keep `isPlainLineOf`, `lineToDecrement`).

- [ ] **Step 1: Write failing tests** (replace the `describe("composeVariation")` block; keep `lineToDecrement` tests but rewrite their setup with `addPiece` + `setLineModifiers`/`setLinePrice` instead of `composeVariation`):
  - `"addPiece never merges"`: 3× `addPiece(diavola)` → 3 lines, each `quantity` 1.
  - `"repeatLine inserts a copy right after"`: lines `[A, B]` (B has `[noFunghi]`, notes `["Prima"]`) → `repeatLine(B)` → `[A, B, B']`, B' same modifiers/notes, new lineId, quantity 1.
  - `"repeatLine copies one piece of a multi-piece row"`: `addLines` a row quantity 3 → `repeatLine` → original still 3, copy 1.
  - `"repeatLine on the coperto bumps its quantity"`: `setCopertoLine(coperto, 2)` → `repeatLine(thatId)` → one coperto line, quantity 3.
  - `"lastLineOf returns the newest row of the dish"`: `addPiece(d)`, `addPiece(m)`, `addPiece(d)` → returns the third line; unknown id → `undefined`.
- [ ] **Step 2: Run** `npx vitest run src/stores/ticket-store.test.ts` — Expected: FAIL (`addPiece is not a function`).
- [ ] **Step 3: Implement** in `ticket-store.ts`; delete `composeVariation` and its helpers that become unused.
- [ ] **Step 4: Run** same command — Expected: PASS, including `"plain taps of the same dish still merge"`.
- [ ] **Step 5: Commit** `feat(telefono): una riga per pezzo, Ripeti nel negozio dell'ordine`

---

### Task 2: Remove V1/V2 and the long-press "add" sheet; menu long press edits the last piece

**Files:**
- Delete: `src/mobile/variants/var-mode-store.ts`, `src/mobile/variants/var-mode-badge.tsx`, `src/mobile/variants/shared/piece-picker.tsx`
- Modify: `src/mobile/components/m-header.tsx`, `src/mobile/variants/b/order/header.tsx` (drop `<VarModeBadge />`), `src/mobile/components/variation-screen.tsx` and `src/mobile/variants/b/order/variation-sheet.tsx` (drop `mode="add"`, `available`, quantity stepper, PiecePicker/ConversionPreview; `onConfirm(mods, basePrice, notes)`), `src/mobile/components/order-screen.tsx`, `src/mobile/variants/b/order/index.tsx`, `src/mobile/variants/c/index.tsx`, `src/lib/ui-test/record.ts`, `src/lib/ui-test/record.test.ts`, `src/mobile/variants/ui-test.ts`, `src/lib/i18n/uiab/var.ts`, `src/lib/i18n/uiab/index.ts`

**Interfaces:**
- Consumes: `addPiece`, `lastLineOf`, `lineToDecrement` (Task 1).
- Produces: i18n `uiab.var.addFirst` ("Aggiungi prima con +" / "Add it with + first"), `uiab.var.repeat` ("Ripeti" / "Repeat") — `uiab/var.ts` is rewritten to hold only these two keys.
- `UiTestRecord` loses `varMode`, `conversions`, `conversionMs`, `conversionPieces`, `conversionAvailable`, `partialConversions`, `quickFixes`; `UiTestEvent` loses `"conversion" | "quickFix"`; `useUiTestRun` returns `{ mark, finish }` again.

- [ ] **Step 1: Update tests** in `record.test.ts`: delete the `"variation test (V1/V2)"` block and the V1/V2 fields from `base`; add `"accepts a record without V1/V2 fields"` → `isUiTestRecord(buildUiTestRecord({...base, events: []}))` true and the object has no `varMode` key.
- [ ] **Step 2: Run** `npx vitest run src/lib/ui-test/record.test.ts` — Expected: FAIL (record still carries `varMode`).
- [ ] **Step 3: Implement** record/hook removal; delete the three files; strip the sheets; in each of the three screens:
  - `handleAdd` → `addPiece(...)` (same label args as today).
  - long press on a menu row: `const line = lastLineOf(lines, item.id)`; if `line && canEditLine(item.id)` → `uiTest.mark("variation"); setEditLine(line)`; if no `line` → `toast(t("uiab.var.addFirst"), { duration: 2000 })`; never `setComposeItem`.
  - delete `composeItem` state, `composeOpenedAt`, `handleCompose`, the "add" sheet and the `checkQuickFix` calls.
- [ ] **Step 4: Run** `npx vitest run && npx tsc --noEmit && npx next lint --dir src/mobile --dir src/lib --dir src/stores` — Expected: green (lint errors in files you did not touch are not yours: note them, don't fix).
- [ ] **Step 5: Commit** `feat(telefono): pressione lunga = solo variazioni, via il test V1/V2`

---

### Task 3: Review sheets — long press edits the row, + repeats it

**Files:**
- Modify: `src/mobile/components/ticket-lines.tsx` (A and C), `src/mobile/variants/b/order/ticket-lines.tsx` (B)

**Interfaces:**
- Consumes: `repeatLine` (Task 1), `uiab.var.repeat` (Task 2), `useLongPress` from `src/hooks/use-long-press.ts`.

- [ ] **Step 1:** Row body gets `useLongPress` (extract a small `LineRow` component per file if hooks-in-map is needed): long press → `onEditModifiers(l)` when `canEditLine(l.menuItemId)`; tap keeps today's behaviour.
- [ ] **Step 2:** Row +: `l.coperto ? setQuantity(l.lineId, l.quantity + 1) : repeatLine(l.lineId)`; `aria-label` = `t("uiab.var.repeat")` + name for non-coperto. Row − unchanged (`setQuantity(..., q-1)`; quantity 1 removes the row).
- [ ] **Step 3: Run** `npx tsc --noEmit && npx next lint --dir src/mobile` — Expected: no errors in these two files.
- [ ] **Step 4: Commit** `feat(telefono): riepilogo, pressione lunga sulla riga e + che ripete`
- [ ] **Step 5 (manual, :3001, mobile 375×812, layout C then A then B):** table → + ×3 on 1202 → 3 rows; long press 1202 on menu → sheet "Salva" edits row 3; review: long press row 2 → −mozzarella → Salva; row 3 + → copy below; coperto + → quantity up, one row; long press on a dish not ordered → toast; menu − removes newest plain row. Do **not** press Invia. Screenshot C review with the three 1202 rows.

---

### Task 4: Final checks

- [ ] **Step 1:** `npx vitest run` → all pass; `git status --short` shows none of your files left unstaged.
- [ ] **Step 2:** Update memory `variation-on-pending-pieces.md` → describe the new model (one row per piece, V1/V2 removed) and its `MEMORY.md` line.
