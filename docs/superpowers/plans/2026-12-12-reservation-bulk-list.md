# Lista prenotazioni Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** "Lista" button on `/prenotazioni` to type many bookings as rows, save them, then open the existing auto-assign review.

**Architecture:** Pure row validation in `src/lib/reservations/bulk-rows.ts` (unit-tested). UI `src/components/reservations/bulk-entry.tsx` saves rows one by one with `createReservation` (tableIds []), then the page refreshes the day and switches to the existing `review` view.

**Tech Stack:** Next 14, React, TypeScript, vitest, Supabase RPC `save_reservation`.

**Spec:** `docs/superpowers/specs/2026-12-12-reservation-bulk-list-design.md`

## Global Constraints

- Button only when `canPlan` (module on + `plan_floor` + not phone).
- Phone never required in the list, even with `phone_required` on.
- Review opens with `allowMoves: false`.
- Every new string in both `it` and `en` of `src/lib/i18n/dictionaries.ts`, domain `reservations`.
- tsconfig ES5 typecheck: no for…of over Map/Set.
- Test only on dev `:3001`, never `:3000`.

## Review Focus

- Row with only tags/phone but no name, persons, time → counts as content → incomplete (red), not silently dropped. Rule: a row is empty only when name, persons, time, phone are blank AND no tags.
- Time "25:00", "8:5", "" → invalid; "8:30" accepted as 08:30.
- Persons "0", "-2", "2.5", "abc" → invalid.
- Double click on save → second click ignored (busy).
- One row fails on the server → saved rows leave the grid, failed row stays with its error, review not opened.

---

### Task 1: Row validation

**Files:**
- Create: `src/lib/reservations/bulk-rows.ts`
- Test: `src/lib/reservations/bulk-rows.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export interface BulkRow { key: string; name: string; party: string; time: string; phone: string; tagIds: string[] }
  export type BulkField = "name" | "party" | "time";
  export interface ParsedRow { key: string; customerName: string; partySize: number; reservedAt: Date; phone: string; tagIds: string[] }
  export function emptyRow(time?: string): BulkRow            // key = random id
  export function isEmptyRow(r: BulkRow): boolean
  export function normaliseTime(s: string): string | null      // "8:30" -> "08:30", invalid -> null
  export function parseBulkRows(rows: BulkRow[], day: string): { valid: ParsedRow[]; errors: Map<string, BulkField[]> }
  ```
  `day` = "YYYY-MM-DD"; reservedAt built with `dayStart(day)` + setHours (local time, same as reservation-form).

- [ ] **Step 1: Write failing tests** — cases: empty rows skipped (no valid, no errors); full row → ParsedRow with trimmed name, partySize 4, reservedAt hours 20 min 30; tags-only row → errors ["name","party","time"]; party "0","2.5","abc" → error "party"; time "25:00","" → error "time"; "8:30" → valid 08:30; phone "" ok.
- [ ] **Step 2:** `npx vitest run src/lib/reservations/bulk-rows.test.ts` → FAIL (module missing).
- [ ] **Step 3:** Implement. Party: `/^\d+$/` and ≥1. Time: `/^(\d{1,2}):(\d{2})$/`, h<24, m<60.
- [ ] **Step 4:** Re-run → PASS.
- [ ] **Step 5:** Commit both files.

### Task 2: Bulk entry screen + page wiring + i18n

**Files:**
- Create: `src/components/reservations/bulk-entry.tsx`
- Modify: `src/app/prenotazioni/page.tsx`, `src/lib/i18n/dictionaries.ts`

**Interfaces:**
- Consumes: Task 1; `createReservation` (`src/lib/api.ts`); `TableTag`.
- Produces: `BulkEntry({ day, tags, onDone(savedIds: string[] | null) })`.

- [ ] **Step 1: BulkEntry** — header (back button "Torna alla lista", title "Lista prenotazioni", day shown). Grid rows: Nome input, Persone (inputMode numeric, w-20), Ora (`type="time"` step 900), tag chips (same chip style as reservation-form), Telefono (tel), trash. Start 5 rows; "+ Riga" adds `emptyRow(last row's time)`; Enter in the last row's inputs adds a row and focuses its name. Red ring on fields from `errors` (shown only after a save attempt). Footer: count of valid rows + "Salva e organizza sala" (disabled while busy or 0 valid). Save: parse; if errors → toast, stop; else create sequentially; collect ids; failed rows keep their error text under the row; if none failed → `onDone(ids)`, else toast with the counts and remove saved rows.
- [ ] **Step 2: Page** — View += `{ kind: "bulk" }`. "Lista" button (icon `ListPlus`, outline, h-11) beside "Nuova prenotazione" only when `canPlan && view.kind === "list"`; day controls disabled as for other views. On `onDone(ids)`: `null` → list; else (`refresh()` returns void) set a `pendingReview` ids state, `await refresh()`, and in an effect, once `snapshot` contains them, setView `{ kind: "review", ids: [...ids, ...booked unassigned of the day], allowMoves: false }`. Ids not in `ctx.bookings` filtered out.
- [ ] **Step 3: i18n** — keys in `reservations` (it / en): `bulkButton` "Lista"/"List", `bulkTitle` "Lista prenotazioni"/"Reservation list", `bulkAddRow` "Riga"/"Row", `bulkRemoveRow`, `bulkSave` "Salva e organizza sala"/"Save and arrange the floor", `bulkReady` "{count} pronte"/"{count} ready", `bulkFixRows` "Completa le righe in rosso"/"Complete the rows in red", `bulkPartial` "Salvate {saved}, non salvate {failed}"/"Saved {saved}, not saved {failed}", column labels reuse existing keys where present (`floor.customerName`, `reservations.phoneOptional`).
- [ ] **Step 4:** `npx tsc --noEmit -p .` and `npm run lint` → no new errors.
- [ ] **Step 5:** Commit the three files.

### Task 3: Verify on :3001

- [ ] Dev `./rms` (:3001). As Admin: Prenotazioni → Lista → 3 rows (one with Accessibile, one incomplete) → incomplete red, save blocked → fix → save → review shows the 3 + existing unassigned → Conferma → tables in list. Cancel path: rows remain unassigned. Clean test bookings by id via psql.
