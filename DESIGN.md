---
name: Restaurant Bot
description: Back-of-house management for one venue — Sala, Cassa, Cucina, Prenotazioni, on till, phone and kitchen tablet.
colors:
  ink: "oklch(0.141 0.005 285.823)"
  charcoal-action: "oklch(0.21 0.006 285.885)"
  paper: "oklch(1 0 0)"
  zinc-wash: "oklch(0.967 0.001 286.375)"
  zinc-rule: "oklch(0.92 0.004 286.32)"
  zinc-quiet: "oklch(0.552 0.016 285.938)"
  zinc-ring: "oklch(0.705 0.015 286.067)"
  alarm-red: "oklch(0.577 0.245 27.325)"
  table-free-blue: "#2563eb"
  table-seated-yellow: "#facc15"
  table-ordered-red: "#dc2626"
  table-dirty-brown: "#92400e"
  warning-amber: "#f59e0b"
  ready-green: "#059669"
  assistant-violet: "#7c3aed"
typography:
  headline:
    fontFamily: "ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: 1.33
  title:
    fontFamily: "ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.4
  body-lg:
    fontFamily: "ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  body:
    fontFamily: "ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.43
  label:
    fontFamily: "ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.33
  micro:
    fontFamily: "ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.625rem"
    fontWeight: 500
    lineHeight: 1.2
rounded:
  sm: "4px"
  md: "6px"
  lg: "8px"
  xl: "12px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
components:
  button-primary:
    backgroundColor: "{colors.charcoal-action}"
    textColor: "{colors.paper}"
    rounded: "{rounded.md}"
    padding: "8px 16px"
    height: "36px"
  button-primary-touch:
    backgroundColor: "{colors.charcoal-action}"
    textColor: "{colors.paper}"
    rounded: "{rounded.md}"
    height: "48px"
  button-outline:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "8px 16px"
    height: "36px"
  button-ghost:
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    height: "36px"
  button-destructive:
    backgroundColor: "{colors.alarm-red}"
    textColor: "{colors.paper}"
    rounded: "{rounded.md}"
    height: "36px"
  chip-filter:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.full}"
    padding: "4px 12px"
  chip-filter-active:
    backgroundColor: "{colors.charcoal-action}"
    textColor: "{colors.paper}"
    rounded: "{rounded.full}"
  input:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "4px 12px"
    height: "36px"
  card:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.xl}"
    padding: "24px"
  menu-tile:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "12px"
  nav-item-active:
    backgroundColor: "{colors.charcoal-action}"
    textColor: "{colors.paper}"
    rounded: "{rounded.lg}"
    height: "48px"
---

# Design System: Restaurant Bot

## Overview

**Creative North Star: "The Back-of-House Tool"**

Restaurant Bot looks like the equipment behind the kitchen door: plain, sturdy, undecorated, and judged only by how well it works in the middle of a rush. The surface is white paper and near-black ink in cool zinc greys. Nothing on screen is there to be admired. The bill, the table numbers, the menu and the clock carry the screen; chrome stays thin and grey so they can.

Density is calm and compact. The till shows the whole bill on the left and a grid of menu tiles on the right at once; the floor map fills the screen with tables. Controls are quiet and close together, but every control a finger reaches mid-service keeps a real touch size (40–48px). Compactness comes from tight spacing and small type, never from shrinking hit areas.

Colour is reserved for meaning. The four table states, the kitchen's ageing tickets, warnings, "ready" and the AI assistant each own one hue; everything else is grey. One near-black fill marks the single most important action on a screen (Paga, Invia, the active nav item). The current styling began as the stock shadcn zinc theme, and that neutrality is now deliberate: it is the backdrop the state colours need.

**Key Characteristics:**
- White paper, near-black ink, cool zinc greys for all chrome.
- Hue means state; never decoration.
- One charcoal-filled primary action per view.
- Compact layouts, touch-sized targets on service surfaces.
- System sans-serif throughout, tabular numbers for money.
- Flat surfaces separated by 1px rules; shadows only on things that float.

## Colors

A neutral zinc ledger with a small, strict set of signal hues.

### Primary
- **Charcoal Action** (`charcoal-action`): fills the one main action per screen (Paga · total, primary dialogs), the active sidebar item, active segmented controls and filter chips. Hover drops it to 90% opacity.

### Neutral
- **Ink** (`ink`): all body text, headings, prices, table numbers.
- **Paper** (`paper`): page, card, tile and popover background. The app runs light only.
- **Zinc Wash** (`zinc-wash`): secondary buttons, hover fills, muted panels.
- **Zinc Rule** (`zinc-rule`): every border, divider and input stroke.
- **Zinc Quiet** (`zinc-quiet`): secondary text — modifiers under a dish, timestamps ("INVIATO 15:57"), item counts, placeholders.
- **Zinc Ring** (`zinc-ring`): keyboard focus ring.

### Signal hues (state only)
- **Table Free Blue** (`table-free-blue`): free table. Shapes use a 15% fill with a solid stroke.
- **Table Seated Yellow** (`table-seated-yellow`): seated, nothing ordered yet. Badge text is black on it.
- **Table Ordered Red** (`table-ordered-red`): order sent; also a late kitchen ticket.
- **Table Dirty Brown** (`table-dirty-brown`): needs clearing — muddy on purpose so it reads as "dirty", not as an alert.
- **Alarm Red** (`alarm-red`): destructive actions and errors (delete, void, cannot reach the database), plus count badges on nav icons.
- **Warning Amber** (`warning-amber`): held print jobs, kitchen tickets ageing, smart-floor alerts, unsaved or pending states.
- **Ready Green** (`ready-green`): done — dish ready, payment complete, printer online.
- **Assistant Violet** (`assistant-violet`): anything the AI assistant or smart-floor module proposes (Scrivi l'ordine, suggested tables, booked group outlines). Violet says "a machine suggested this; a person decides."

### Named Rules
**The Hue-Is-State Rule.** A hue appears only when it means one of the states above. Grey is the default; if a colour can't be named as a state, it doesn't ship.

**The One Charcoal Rule.** Each view has at most one charcoal-filled button. Everything else is outline, ghost or wash.

**The Floor Legend Rule.** Blue / yellow / red / brown mean table states everywhere — floor map, grid, phone, badges, legend. Never reuse those four for anything else on a screen that shows tables.

## Typography

**Body Font:** system sans-serif (`ui-sans-serif, system-ui`), so SF on the Mac till and Roboto on Android phones.

**Character:** Neutral and native. The type disappears so the numbers read first. Weight (500/600) carries hierarchy, not new fonts.

### Hierarchy
- **Headline** (600, 24px): page titles in Settings and other admin pages; on the phone, 24px bold for table numbers and the amount to pay.
- **Title** (600, 20px): the bill total, the table name in the till header, split-bill amounts, error-state titles.
- **Body Large** (400, 16px): form inputs on phones (prevents zoom), the phone order flow.
- **Body** (400, 14px): the default — bill lines, menu tile names, buttons, lists, nav labels.
- **Label** (500, 12px): secondary info, section dividers (uppercase timestamps "INVIATO 15:57"), badges, sidebar user role.
- **Micro** (500, 10–11px): bottom tab-bar labels on phones and dense map captions only.

### Named Rules
**The Tabular Money Rule.** Prices, totals, covers and counts use `tabular-nums` so columns line up down the bill.

**The Weight-Not-Size Rule.** Emphasise with 500/600 before going up a size. 20px is the largest size on the till and kitchen; the phone allows 24px bold only for table numbers and the amount to pay.

## Layout

- **Desktop / till:** a fixed left sidebar (96px icon rail on small desktops, 224px with labels from `lg`), then content filling the rest of the viewport (`h-dvh`, internal scroll, never page scroll).
- **Cassa (till):** two panes — the bill on the left (header, scrolling lines, fixed footer with total and actions), menu search and a 2-column tile grid on the right.
- **Sala:** title row with an inline colour legend, a toolbar of segmented controls and pill filters, then the floor map filling the rest of the screen.
- **Phone (`/m`):** owns the whole viewport, bottom tab bar (56px min, respects the safe-area inset), bottom sheets instead of dialogs, search pinned to the bottom edge.
- **Kitchen (`/kitchen`):** one tab per station, ticket columns.
- **Spacing:** 4px base. Gaps of 8px inside controls, 12px between tiles, 16px panel padding, 24px card padding. Compact density: lists are tight, sections split by 1px rules rather than extra whitespace.
- **Breakpoints:** Tailwind defaults (`sm` 640px swaps the phone bottom nav for the sidebar, `lg` 1024px widens the sidebar).
- Pinch-zoom is disabled on tablets to stop accidental zoom while tapping fast.

## Elevation & Depth

Flat by default. Panels, the bill, menu tiles and the floor map sit on paper and are separated by 1px Zinc Rule borders. Small shadows on buttons and cards (`shadow-sm` / `shadow`) are faint and stay faint. Real elevation is reserved for things that float above the work: dialogs, bottom sheets, popovers, toasts and the floating alert pills (e.g. "Ritardi cucina: 5").

### Shadow Vocabulary
- **Hairline** (`0 1px 2px 0 rgb(0 0 0 / 0.05)`): outline buttons, inputs.
- **Resting** (`0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1)`): primary buttons, cards.
- **Floating** (`0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)`): dialogs, sheets, floating alert pills.

### Named Rules
**The Float-Only Rule.** A strong shadow means "this sits above the work and wants attention". Anything that lives in the layout uses a border, not a shadow.

## Shapes

Gently rounded, never soft. Buttons, inputs and badges use 6px corners; nav items and menu tiles 8px; cards and dialogs 12px. Pills (`full`) are for filter chips, count badges, the covers button and floating alerts. Tables on the floor map keep the shape drawn in the editor (rectangles and circles); their outline is the state stroke.

## Components

Calm, compact and sturdy: thin outlines, quiet greys, one solid fill where the work happens.

### Buttons
- **Shape:** gently rounded (6px).
- **Primary:** Charcoal Action fill, paper text, 14px/500, 36px tall in admin; 48px tall on the till footer (Paga · total) and phone actions.
- **Hover / Focus:** 90% fill on hover; 1px Zinc Ring focus ring; disabled at 50% opacity.
- **Outline:** paper background, Zinc Rule border, hairline shadow, wash on hover — the default for secondary actions (Pre-conto, Dividi, the "…" more button).
- **Ghost:** no border; wash on hover. Toolbars and icon actions.
- **Destructive:** Alarm Red fill, only for irreversible actions.
- **Icons:** Lucide, 16px inside buttons, 20–24px in navigation.

### Chips
- **Style:** pill outline, 12–14px text — Sala filters (Libero, Occupato, Accessible, Child friendly), room switcher (Sala / Giardino).
- **State:** active chip turns Charcoal Action fill with paper text.

### Cards / Containers
- **Corner Style:** 12px.
- **Background:** paper.
- **Shadow Strategy:** Resting, faint (see Elevation).
- **Border:** 1px Zinc Rule.
- **Internal Padding:** 24px; 12px for dense tiles.

### Inputs / Fields
- **Style:** 1px Zinc Rule stroke, transparent/paper fill, 6px corners, 36px tall (44px+ on phones), leading search icon in Zinc Quiet.
- **Focus:** 1px Zinc Ring.
- **Error / Disabled:** Alarm Red text below; 50% opacity disabled.

### Navigation
- **Desktop:** left sidebar on paper with a right border. Items are icon + label, 14px, in ink; active item is a Charcoal Action filled block (8px corners) with paper text. Count badges (Alarm Red pill) sit on the icon. User name and role at the bottom with "Cambia utente".
- **Phone:** bottom tab bar, 56px, icon over 10px label, ink when active.

### Menu Tile (signature)
- Outline card (8px, Zinc Rule border), dish name in 14px/500 ink, notes in 12px Zinc Quiet, price in 12px Zinc Quiet at the bottom. Two columns in the till. Tapping adds the dish to the bill.

### Bill Line (signature)
- Quantity ("1×") left, dish name 14px ink, modifiers below in 12px Zinc Quiet, price right-aligned tabular. Lines grouped under uppercase 12px send-time dividers ("INVIATO 15:57").

### Floor Table (signature)
- Drawn shape with a 15–40% state fill and a solid state stroke, table number centred in bold ink. Linked or booked groups get a dashed Assistant Violet outline with a small label (time · name · covers).

## Do's and Don'ts

### Do:
- **Do** keep chrome in zinc greys and let hue mean only state (The Hue-Is-State Rule).
- **Do** give each view one Charcoal Action button and make the rest outline or ghost.
- **Do** keep finger-reached service controls at 40–48px tall even when the layout is compact.
- **Do** use `tabular-nums` for every price, total and count.
- **Do** separate sections with 1px Zinc Rule borders before reaching for whitespace or shadow.
- **Do** mark AI and smart-floor suggestions with Assistant Violet so staff can tell a suggestion from a fact.
- **Do** use the theme tokens (`bg-primary`, `text-muted-foreground`, `border`) instead of raw Tailwind greys.

### Don't:
- **Don't** add decorative colour, gradients, illustrations or imagery to service screens.
- **Don't** reuse table-state blue/yellow/red/brown for anything else on a screen with tables.
- **Don't** put strong shadows on things that live in the layout.
- **Don't** go above 20px type on the till or kitchen, or above 24px on the phone (where 24px bold is kept for table numbers and the amount to pay).
- **Don't** shrink hit areas to gain density; tighten spacing instead.
- **Don't** introduce a second font family.
- **Don't** build a dark theme by accident: dark tokens exist in `globals.css` but nothing turns them on, and the app is light only.
