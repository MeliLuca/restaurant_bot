# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

Responsive web app served on the venue's local network. Desktop/touch till, waiters' phones (mobile web/PWA at `/m`, no native app) and a kitchen tablet (`/kitchen`).

## Users

Staff of one specific restaurant (the owner's own venue). No single role takes priority; every surface must work for the person who uses it:

- **Cashier at the till** (`/pos`, "Cassa"): opens bills, enters orders, splits and takes payment, prints pre-conto and conto.
- **Waiters on phones** (`/m`): open a table, take the order, move tables, take payment while walking the floor.
- **Kitchen / pizzeria / bar staff** (`/kitchen`): read live tickets per station and mark dishes ready.
- **Owner / manager**: menu, floor maps, print layouts, reservations, analytics, settings.

Staff sign in by picking their name and entering a short PIN; each role sees only what it needs.

## Product Purpose

Run a whole service in one system: dining room and tables, orders, kitchen tickets and printing, the bill, takeaway, reservations and the end-of-night numbers. Success is a rush where nobody waits on the software: orders reach the right station, bills are right, and nothing is lost when a printer or device fails.

## Positioning

Built for one real venue rather than a generic market: it carries that restaurant's actual house menu, codes, printers, rooms and habits, runs entirely on one computer in the venue (no cloud dependency), and is shaped around Italian service rituals (coperto, comanda, pre-conto, tavoli collegati, cambio tavolo).

## Operating Context

- **Touchscreen till**: the till is used by finger, not mouse. Targets, spacing and gestures must suit fingers.
- **Fast, noisy rush**: peak service under time pressure; a wrong tap costs money or a dish. Speed and error recovery (undo, confirmations on irreversible steps) matter.
- **Mixed tech comfort**: some staff are not comfortable with technology. Plain words, large targets, predictable layouts.
- Local network only; one host machine running Next.js + local Supabase. Phones and tablets connect over Wi-Fi.
- ESC/POS receipt printers per station (kitchen, pizzeria, bar); held tickets and a reprint popup on every device when a printer is down.
- Physical artefacts: kitchen tickets (comande), bills (conto/pre-conto), takeaway labels.

## Capabilities and Constraints

- Menu of thousands of items: search-first entry by name, code (`codice`), ingredient or category; paginated fetches.
- Per-dish variations (add/remove ingredients, pantry add-ons, automatic pricing), quick line notes, coperto asked once per table, drafts kept until sent.
- Split bill, price override, pre-conto, cash/card payment.
- Drawn floor maps per room (editor in Settings → Mappe sala), table colour states (free, open, ordered, waiting for bill), linked tables, table moves.
- Kitchen display with ageing tickets (amber → red), one tab per station.
- Reservations, optional smart floor module (auto-assign, walk-ins, waitlist).
- Takeaway with nightly counter and saved labels.
- Analytics: sales, best sellers, table turnover, hours.
- AI assistant (prototype, local Ollama model, off by default via `.env.local`): turns written orders into bill lines.
- Bilingual UI: Italian default, English switchable in Settings. Every string lives in both locales (`src/lib/i18n`).
- Stack fixed by the codebase: Next.js 14 / Node 18, React, TypeScript, Supabase (local Docker), Tailwind, Radix UI, Recharts.
- Open: currency is still displayed as USD; switching to EUR is undecided and out of scope so far.

## Brand Commitments

- Product name: **ePino** (chosen 2026-12-28; "e" as in e-mail, always red). Repo and README still say **Restaurant Bot**. Tagline "Prenotazioni · Incassi · Numeri · Ordini", login screen and full logo only. The venue's own name is a separate setting (Impostazioni, printers).
- Italian terminology is the product's own vocabulary (Cassa, Sala, comanda, coperto, conto, Accoglienza, Prenotazioni, Asporto); keep it rather than translating it away in the Italian UI.
- Logo: the Santo mascot; files, colours and rules in `brand/GUIDA.md`. UI styling is still the stock shadcn/zinc theme.

## Evidence on Hand

- Real house menu imported from the venue's CSV listino.
- Screenshots: `docs/screenshots/start-screen.jpg`, `docs/screenshots/floor-map.jpg`, `docs/screenshots/till.jpg`.
- Load-test results (10/30/50 virtual waiters with fake printers) recorded in project notes.
- No testimonials, customer list, pricing or other venues exist; do not invent them.

## Product Principles

1. **Service speed first.** The fastest correct path for the common case beats completeness; rare actions can be one level deeper.
2. **Mistakes are cheap to fix.** Undo, clear state, and confirmation only where an action is irreversible (send, pay, delete).
3. **Readable by anyone on staff.** Plain words, big touch targets, the same layout every time; no feature should need training to find.
4. **Never lose an order.** Failures (printer off, flaky Wi-Fi) are surfaced loudly and recoverable on every device.
5. **One venue's truth.** Model the restaurant's real rituals and data, not a generic POS.

## Accessibility & Inclusion

- Touch-first: generous hit targets on till, phone and kitchen tablet.
- Staff with low tech comfort: plain language, predictable placement, no hidden gestures for essential actions.
- Bilingual IT/EN from the same screens.
- No formal WCAG level has been set.
