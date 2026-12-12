# Sottoconto dalla pagina del tavolo — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Sulla pagina tavolo del telefono, un pulsante "Sottoconto" e un [+] su ogni card di conto.

**Architecture:** La scelta del nome del sottoconto esce dal foglio azioni e diventa `NewSplitForm`, usato dal foglio e da `TableDetail`. Nessun cambio a dati o stampe.

**Tech Stack:** Next 14, React, Tailwind, i18n in `src/lib/i18n/dictionaries.ts`.

**Spec:** `docs/superpowers/specs/2026-12-12-sottoconto-da-tavolo-design.md`

## Global Constraints
- Ogni testo nuovo va in it ed en (`m.splitButton`: "Sottoconto" / "Sub-bill"; `m.addToSplitAria`: "Aggiungi un ordine a {name}" / "Add an order to {name}").
- Prova solo su dev :3001, mai su :3000 (produzione).

## Review Focus
- Nome già aperto scritto a mano (es. "1" quando B2/1 esiste): si apre quel sottoconto e non se ne crea un doppione, perché la rotta porta all'ordine aperto per (tavolo, nome).
- Telefono stretto (375 px): i due pulsanti stanno su una riga senza andare a capo.
- Un link dentro un altro link non è HTML valido: il [+] deve stare accanto al link della card, non dentro.
- Dopo l'invio da un sottoconto si torna a `/m/t/[id]`. Il comportamento resta quello attuale e va verificato.

---

### Task 1: NewSplitForm condiviso
**Files:** Create `src/mobile/components/new-split-form.tsx`; Modify `src/mobile/components/table-actions-sheet.tsx` (vista `split`).
**Produces:** `NewSplitForm({ tableId, openSplits, onBack }: { tableId: string; openSplits: (string|null)[]; onBack?: () => void })`. Contiene suggerimenti, campo nome, "Vai" e "Indietro" (solo se c'è `onBack`).
- [ ] Spostare il markup della vista `split` nel componente; il foglio lo usa con `onBack={() => setView("menu")}`.
- [ ] `npx tsc --noEmit` pulito.

### Task 2: Pagina tavolo
**Files:** Modify `src/mobile/components/table-detail.tsx`, `src/lib/i18n/dictionaries.ts`.
- [ ] Riga con due pulsanti: Aggiungi ordine | Sottoconto (`SplitSquareHorizontal`). Sottoconto attiva/disattiva un `NewSplitForm` sotto la riga.
- [ ] Ogni card: wrapper `div` con il `Link` al conto più un `Link` [+] a `mRoutes.order(tableId, o.subtable)` con aria `m.addToSplitAria`.
- [ ] Verifica su :3001 a viewport mobile: creare B?/1, inviare, tornare al tavolo, creare /2 con un tocco, aggiungere a /1 con [+].
- [ ] Commit.
