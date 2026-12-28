---
name: ux-review
description: "Use when creating or modifying any UI component, screen, dialog, gesture or interaction in this restaurant POS: any .tsx under src/components/, src/mobile/ or src/app/ (desktop cassa /pos, phone /m, settings, sala, kitchen). Apply at design time and again before finishing the UI change."
---

# UX review

Users: waiters standing, in a hurry, phone in one hand (`/m`); cashier at the counter (`/pos`, mouse or finger). Every wasted tap costs service time. Sources: `sources.md` (human reference, no need to load).

## How to apply
1. Before coding: pick the surface (Mobile / Desktop), design against Core + that section + Project patterns.
2. Before finishing: check every rule, but report only violations (`file:line → fix`) plus one line with the count of rules that pass. Fix violations. If a fix changes behaviour already agreed with the user, ask first.
3. Already loaded in this session? Do not invoke the skill again: reuse the checklist below.

## Core (both surfaces) — NN/g heuristics, Shneiderman, ISO 9241-110
- **Status visible.** Every action answers in <0.1 s (feels direct), <1 s keeps flow; >1 s show spinner, >10 s progress + way out. Send/print: show pending / done / failed.
- **Object first, then action.** User picks *which* thing (that pizza, that line, that table), then the verb. An order row is one object, quantity included: an action on "1202 ×3" applies to all 3.
- **Direct manipulation.** Touch/click the thing itself. Never add a separate control (stepper, checkboxes, arrows) just to choose *which pieces* to act on. Qty −/+ on a row is fine: it is the thing.
- **Recognition over recall.** State written on the element: variations under the line (−mozzarella, +alici), badges (QR, sent/pending, paused). Nothing to remember between screens.
- **One word = one meaning, one gesture = one meaning** (consistency, Jakob's law). Same label never names two different actions; system state never silently changes what a gesture does.
- **Undo over "Are you sure?"** for reversible actions (remove line, move, clear draft): do it, show Undo toast (~5–10 s). Confirm only irreversible/costly ones (payment, delete all table orders, chiusura serata), with a specific verb label ("Elimina 3 ordini", not "OK"), no default on the destructive button, destructive button away from the safe one.
- **Error prevention.** Disable what makes no sense now (with reason) instead of erroring after. Safe defaults. Validate inline, not on submit.
- **Errors in plain Italian**: what happened + how to fix. No codes alone.
- **Fewer choices per step** (Hick). Primary action obvious, one per view. Rare options behind ⋯.
- **Fitts.** Frequent targets big and close to where the hand/pointer already is.
- **Contrast** text ≥4.5:1, large text/icons/borders ≥3:1 (WCAG 1.4.3, 1.4.11). Never colour as the only signal (table colours also need text/icon).
- **i18n**: all strings via `src/lib/i18n`, keys in both `it` and `en`.

## Mobile (`/m`, phone, PWA/Android shell)
- **Targets ≥44×44 px** (Apple 44 pt, Material 48 dp; WCAG 2.5.8 floor is 24 px, 2.5.5 is 44). ≥8 px between targets. Small icon → enlarge hit area with padding.
- **One-handed reach.** Primary/frequent actions in lower–middle screen (bottom bar, bottom sheet). Nothing frequent in top corners. Destructive away from the thumb's resting spot.
- **Gestures:** tap = primary action; `+` adds, `−` removes; **long press = open the variation form**: on a menu dish it is for ONE new piece (confirm puts it on the order already varied, X adds nothing; never ask to add it with + first), on an order row it edits that whole row (3× stays 3×). Never reuse a standard gesture for a custom meaning, never make a gesture the only path: every long-press action also reachable by a visible control. Long press via `src/hooks/use-long-press.ts`, not a copied timer. Give feedback while pressing.
- **No hover** on touch: nothing only discoverable on hover.
- **Bottom sheets** for contextual choices; full-screen only for multi-step flows. Sheet keeps the main action reachable without scrolling.
- **Text input last resort**: prefer chips, steppers, recent items. Correct `inputMode` (numeric for qty/price). Keyboard must not cover the field/action.
- **Speed over density**: one column, big rows, search-first for long lists (menu has thousands of items).
- **Respect safe areas** (notch, home indicator) for bottom bars.

## Desktop (`/pos` cassa, Impostazioni, Sala, Analisi)
- **Density is fine, hierarchy is not optional**: group with spacing/alignment, primary action visually dominant.
- **Keyboard**: everything reachable by Tab, visible focus ring, Enter = primary, Esc = close/cancel. Shortcuts for frequent cassa actions as optional accelerators, shown in tooltip/menu.
- **Hover** may reveal secondary actions, never the only path; the cassa may be used with a finger → primary cassa buttons ≥44 px too.
- **Selection model**: click selects the line, then action bar acts on the selection (`src/components/pos/ticket-lines.tsx`). Multi-select explicit (checkbox/shift), never implicit grouping.
- **Editors in a right side panel**: never grow chips/rows inline to edit them; open `SheetContent side="right"` (`src/components/ui/sheet.tsx`). Chip = name + at most a small count.
- **Modal only when blocking**; otherwise panel or inline. No modal on modal.
- **Tables/lists**: sortable where useful, sticky header, empty state that says what to do next.

## Project patterns (decided with the owner 2026-12-18)
- **Equal pieces are one row with a quantity** (same dish, variations, notes, price), on phone and cassa; +/− change that quantity. A different variation is its own row. The rule lives only in `src/stores/ticket-store.ts` (`contentKey`, `tidy`): screens never group. "One line per piece" shipped and the owner reversed it the same day.
- **One step to a varied piece.** Long press on the dish, choose, confirm: the piece is on the order already varied. Requiring an add first and a variation after shipped once and the owner rejected it.
- **+ on a varied row adds one more just like it**; never make the user rebuild a variation.

## Anti-patterns already shipped here — do not repeat
- Same word, two meanings: "+ Aggiungi" ingredient in variation sheet (`pos.addSection`) next to "Aggiungi €12,50" adding the dish to the order (`m.addToOrder`).
- Long press that sometimes varies existing pieces and sometimes adds a new one (system picks).
- "How many of the 3?" selector (stepper / checkboxes) to choose pieces to vary (branch `feat/variazione-pezzi`, V1/V2).
- Inline-expanding chips in settings to show their details.
