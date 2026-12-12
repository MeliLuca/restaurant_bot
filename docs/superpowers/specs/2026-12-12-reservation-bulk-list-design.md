# Lista prenotazioni (bulk entry) — design

Approved 2026-12-12.

## Intent
Planner enters many bookings at once (e.g. from a notebook/phone calls), then the
Sala Smart engine organises the tables in one go, like "Assegna" today.

## Goals
- Button **"Lista"** next to "Nuova prenotazione" on `/prenotazioni`; only when
  `canPlan` (module on + `plan_floor` + not phone).
- Table view, day = page day. Row: Nome · Persone · Ora · tag chips (existing
  `table_tags`) · telefono (optional). 5 empty rows to start, "+ riga", Enter on the
  last row adds one, trash per row. Empty rows ignored; incomplete rows red and
  save blocked.
- Phone NOT required here even if `phone_required` is on.
- **"Salva e organizza sala"**: create every row unassigned (`createReservation`,
  tableIds []), then open the existing review (`planAssignments`) with the new ids +
  the day's booked reservations still without tables. allowMoves off by default.
  Confirm writes tables; cancel leaves the bookings unassigned in the list.
- If some rows fail: saved ones stay, failed rows stay in the grid with the error.
- i18n IT + EN.

## Non-goals
- No table number per row, no free-text paste parsing, no new atomic RPC.

## Approaches
1. Grid + reuse createReservation + existing PlanReview (chosen: least code, same engine).
2. Free-text paste parsing (rejected: user wants rows, parsing errors).
3. New atomic bulk RPC (rejected: more work, partial save is acceptable).
