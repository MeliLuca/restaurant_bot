# Modulo "Ordina dal tavolo" (QR) — architettura

## Contesto

I clienti seduti al tavolo scansionano un QR, si apre una pagina web con il tavolo già impostato, ordinano piatti e bibite con le stesse regole dei camerieri (variazioni, prezzi, note, coperto), vedono carrello e conto, ordinano altri giri e pagano. Il modulo è su internet; il gestionale resta sulla rete locale.

Decisioni prese con l'utente:
- **Tavolo aperto prima**: il QR accetta ordini solo mentre il tavolo è stato aperto dallo staff; a tavolo chiuso il link è morto. I giri vanno dritti in cucina.
- **Carrello condiviso** per tavolo, sincronizzato su tutti i telefoni.
- **Pagamento intero o in parti** (righe proprie / alla romana), riusando le logiche della cassa. Fornitore da scegliere dopo: ora solo interfaccia + API + provider finto.
- **Cloud + ponte locale**: sito clienti su hosting esterno con un suo DB; un servizio nel ristorante si collega *in uscita*. Nessuna porta aperta sul router; se internet cade la sala lavora normalmente.

Vincoli trovati nel codice:
- Oggi il browser scrive direttamente su Supabase con la chiave pubblica e senza RLS → il sito clienti non deve **mai** vedere né il DB locale né le sue chiavi.
- I prezzi oggi li calcola il client (`unitPriceWithModifiers` in `src/lib/money.ts`) → per i clienti il prezzo lo ricalcola sempre il ponte, lato ristorante. Il cliente manda solo id (piatto, ingredienti, note), mai importi.
- Next 14 / Node 18 (vedi memoria setup); mai un secondo `next dev` su :3000.

## Architettura

```
 Telefono cliente ──HTTPS──▶ App "Tavola" (cloud, Next 14)  ◀──HTTPS in uscita── Ponte (nel ristorante)
                             + DB cloud (Postgres)                                   │ service key locale
                             solo dati "pubblicabili"                                ▼
                                                                         Supabase locale + /api/print
```

Tre pezzi, ognuno con un compito solo:

1. **App Tavola** (`apps/tavola/`, Next 14 separato, proprio `package.json`, porta 3100 in dev). Pagine cliente + API. Il browser parla solo con queste API; il DB cloud è letto solo dal server.
2. **DB cloud** (Postgres qualsiasi: in dev un container docker, in prod Supabase/Neon). Contiene solo: copia del menù pubblicabile, sessioni tavolo, carrelli, giri in uscita, copia del conto, pagamenti. Niente staff, PIN, incassi storici, clienti.
3. **Ponte** (`scripts/bridge/`, processo Node avviato da `./rms start` accanto a Next). Unico pezzo con le chiavi di entrambi i lati. Ciclo ogni ~2 s verso `apps/tavola` su `/api/bridge/*` con token segreto (Bearer + HMAC del corpo):
   - **spinge** menù (a ogni modifica + ogni 5 min), stato tavoli aperti/chiusi, conto aggiornato di ogni tavolo aperto;
   - **tira** i giri inviati e i pagamenti conclusi, li applica in locale, conferma con un `ack` (idempotente per `round_id` / `payment_id`).

Codice condiviso: i moduli puri già esistenti (`src/lib/money.ts`, `src/lib/pos/variation-selection.ts`, `src/lib/pos/bill-preview.ts`, `src/lib/pos/coperto.ts`) vengono importati da Tavola e dal ponte tramite alias di percorso, senza copiarli. Tavola li usa per l'anteprima prezzi; il ponte per il prezzo vero.

## Flusso

**Apertura tavolo (staff).** In Sala, nuovo pulsante "Apri tavolo" sul tavolo libero (oltre al già esistente "fai sedere" da Accoglienza): lo **staff inserisce il numero di coperti** (prompt esistente, obbligatorio), si crea l'ordine aperto con la riga coperto, tavolo `occupied`. Il ponte vede un tavolo con ordine aperto → crea in cloud una `table_session` attiva legata a quell'`order_id`. Checkout/tavolo liberato → sessione chiusa.

**Coperti solo staff.** Il cliente vede la riga "N× Coperto" nel conto in sola lettura: non è nel menù online, non entra nel carrello, nessuna API cliente la modifica. Il ponte scarta qualsiasi riga coperto arrivata da un giro QR. Cambiare i coperti resta il flusso staff attuale (`updateOrderCovers`), che aggiorna il conto anche sui telefoni.

**QR.** Statico per tavolo: `https://<dominio>/t/<qr_token>`, `qr_token` casuale (non il numero del tavolo, non indovinabile), rigenerabile da Impostazioni. Il cliente apre il link → se la sessione è attiva riceve un cookie httpOnly firmato `(session_id, device_id)`; al rientro ritrova carrello e conto. Sessione chiusa → schermata "Tavolo chiuso, chiedi al personale"; i vecchi cookie non valgono per la sessione dei clienti successivi.

**Carrello condiviso.** Righe in `cart_lines` (sessione, device, piatto, quantità, variazioni come id, note). Tutti i telefoni rileggono ogni ~2,5 s (polling semplice, funziona su qualsiasi hosting; il realtime si può aggiungere dopo). Ogni riga mostra "aggiunto da Telefono 2" (nome opzionale). Chiunque preme **Invia in cucina** → il carrello diventa un `round` (`pending`) e si svuota, in una transazione.

**Giro → cucina (ponte).** Prende i `round` pending, per ognuno: rilegge menù e prezzi dal DB locale, scarta piatti non più disponibili, calcola `unit_price` con `unitPriceWithModifiers`, inserisce le righe sull'ordine aperto del tavolo (stessa logica di `sendToKitchen` in `src/lib/api.ts`, estratta in una funzione che accetta un client Supabase), chiama la stessa stampa di `/api/print/order` (coda comande inclusa), marca le righe `order_items.source = 'qr'`. Risponde `accepted` (con eventuali righe rifiutate e motivo) → il telefono mostra "In cucina ✓". Più di 30 s in pending → "Stiamo inviando… se non arriva chiama il cameriere".

**Conto.** Il ponte spinge una copia del conto (righe inviate, chi le ha già pagate, totali, pagamenti) a ogni modifica, così il cliente vede anche ciò che ha ordinato il cameriere.

**Pagamento.** Il cliente sceglie tra i modi **attivati dallo staff** (vedi Impostazioni): tutto il rimanente / alcune righe / quota alla romana. Se nessun modo è attivo, il pulsante "Paga" non c'è e il cliente vede solo il conto. Tavola calcola l'importo dalla copia del conto con `previewItemsPaymentCents` / `previewEvenShareCents` / `remainingBalanceCents`, **blocca** le righe scelte (altri telefoni le vedono "in pagamento") e chiama il provider. A pagamento confermato (webhook) → `payment` `succeeded` → il ponte lo registra in locale come pagamento normale (stessa logica di `recordPayment`, metodo `online`, riferimento del provider). Il tavolo non si chiude da solo: lo staff vede "Pagato online" e fa il checkout come oggi.

## Interfaccia pagamenti (fornitore da scegliere)

`apps/tavola/lib/payments/provider.ts`:
```ts
interface PaymentProvider {
  createCheckout(p: { paymentId: string; amountCents: number; currency: string;
    description: string; returnUrl: string; cancelUrl: string }):
    Promise<{ providerRef: string; redirectUrl: string }>;
  parseWebhook(req: Request): Promise<
    { providerRef: string; status: "succeeded" | "failed" | "canceled" } | null>; // null = firma non valida
  refund?(providerRef: string, amountCents?: number): Promise<void>;
}
```
API cliente: `POST /api/s/payments` `{ mode: "full"|"items"|"even", itemIds?, shares? }` → `{ paymentId, redirectUrl }`; `GET /api/s/payments/:id` (stato); `POST /api/payments/webhook/:provider`. Provider incluso ora: **`mock`** (pagina finta "Paga / Rifiuta") per sviluppo e test. Stripe, SumUp, Satispay, Nexi ecc. diventano un file che implementa l'interfaccia.

## Schema dati

**Locale (migrazione nuova):**
- `tables.qr_token text unique` (generato), rigenerabile.
- `menu_items.description text`, `menu_items.photo_url text` (foto previste, non mostrate ora), `menu_items.visible_online bool default true`; `categories.visible_online bool default true` (es. nascondere "Fuori menù" e coperto come piatto ordinabile).
- `order_items.source text default 'staff'` (`staff` | `qr`).
- `order_payments`: metodo `online` + `provider_ref text`.
- `qr_ordering_settings` (enabled, allow_variations, pay_full, pay_items, pay_even, public_url) + permesso `manage_qr_ordering`, e il segreto del ponte in `.env.local` (mai nel DB, mai `NEXT_PUBLIC_`).

**Cloud (`apps/tavola/db/migrations/`):** `menu_snapshot` (jsonb unico, versione), `settings_snapshot` (copia degli interruttori), `table_sessions` (id, qr_token, table_label, order_id locale, status, opened_at, closed_at), `devices` (session, nome), `cart_lines`, `rounds` + `round_lines` (status pending/accepted/rejected, esito per riga), `bill_snapshots` (session, jsonb, versione), `payments` (session, mode, item_ids, amount_cents, provider, provider_ref, status, recorded_locally_at).

## Interfaccia cliente

Mobile-first, minimale ma colorata (palette propria, separata dal DESIGN.md dello staff, che è per dipendenti). Bilingue IT/EN (riusa il pattern di `src/lib/i18n`, file propri in Tavola).
- **Testata**: "Tavolo 12", lingua, icona conto.
- **Corpo**: lista prodotti della categoria attiva (nome, descrizione breve, prezzo, pulsante +; spazio foto previsto nel componente ma nascosto finché `photo_url` non è mostrato).
- **Colonna categorie a destra**, come richiesto: tocco = scorre alla categoria; scorrendo la lista si evidenzia la categoria corrente.
- **Barra carrello** fissa in basso (n. pezzi, totale, "Vedi carrello") → foglio con le righe, chi le ha aggiunte, ±, "Invia in cucina".
- **Variazioni**: stesso schermo del telefono cameriere ma semplificato (togli ingredienti del piatto, aggiungi con ricerca, note rapide), prezzo in anteprima con le stesse regole.
- **Conto**: giri inviati con stato, totale, pagato/da pagare, "Paga".

## Impostazioni staff

Nuova voce **Impostazioni → Ordini QR**, con una tab **Generale** (interruttori) e le altre funzioni:
- **Modulo attivo** sì/no — spento: ogni QR mostra "Ordini dal tavolo non disponibili", nessun giro accettato.
- **Variazioni permesse** sì/no — spento: il cliente non vede l'editor ingredienti; il ponte rifiuta variazioni nei giri QR. (Le note rapide seguono lo stesso interruttore.)
- **Pagamento online**: tre interruttori indipendenti — *Conto intero*, *Per righe*, *Alla romana*.

Le impostazioni stanno nella tabella locale `qr_ordering_settings` (una riga), modificabili solo con un permesso nuovo `manage_qr_ordering` (dato ai ruoli con `manage_menu`, come fatto per `override_price`). Il ponte le pubblica in cloud a ogni modifica; vengono applicate **due volte**: da Tavola (interfaccia + API rifiutano) e dal ponte (rifiuta comunque). Altre funzioni della pagina: URL pubblico, stato del ponte (ultimo contatto), stampa QR (pagina stampabile con un QR per tavolo + numero), rigenera QR di un tavolo, visibilità online di categorie/piatti, descrizione piatto. Nel POS le righe con `source = 'qr'` hanno una piccola icona; badge "Pagato online" sul tavolo.

## Errori e sicurezza

- Il cliente non manda mai prezzi; il ponte ricalcola e rifiuta righe non valide o non disponibili.
- Limiti: max righe per giro, max giri al minuto per sessione, max dispositivi per sessione, limite richieste per IP su Tavola.
- Internet giù: la sala funziona; i giri restano pending in cloud e partono al ritorno. Ponte giù: Impostazioni mostra "ponte offline"; il telefono avvisa dopo 30 s.
- Conto cambiato mentre un cliente paga (cameriere storna una riga): il ponte registra comunque l'importo incassato come pagamento e lo segnala allo staff, invece di perderlo. Righe bloccate da un pagamento online non si pagano in cassa finché il blocco non scade (10 min) o il pagamento fallisce.
- Ogni messaggio ponte↔cloud è idempotente (`round_id`, `payment_id`): ripetere un `ack` non duplica comande né incassi.

## Suddivisione in sessioni parallele

Idea: i tre pezzi parlano tra loro **solo tramite contratti scritti**. Se i contratti si fissano prima, quattro sessioni possono lavorare insieme senza toccare gli stessi file e senza aspettarsi a vicenda.

### Fase 0 — Contratti e impalcatura (qui, in sequenza, ~1 sessione)
Tutto ciò da cui dipendono le altre, così nessuna deve indovinare:
- `packages/qr-contracts/` (solo tipi TS + validatori zod, nessuna logica): forma di `MenuSnapshot`, `SettingsSnapshot`, `BillSnapshot`, `TableSessionEvent`, `Round`/`RoundResult`, `PaymentRecord`; API ponte↔cloud (`/api/bridge/*`: path, corpo, risposte, firma HMAC); API cliente (`/api/s/*`); interfaccia `PaymentProvider`.
- Migrazione locale `supabase/migrations/2026111x_qr_ordering.sql` completa (colonne, `qr_ordering_settings`, permesso, `source`, metodo `online`) + aggiornamento `database.types.ts`.
- Estrazione in `src/lib/orders/server-ops.ts` di `appendRound(sb, orderId, lines)` e `recordPayment(sb, …)` partendo da `sendToKitchen`/`recordPayment` di `src/lib/api.ts`; `api.ts` le richiama, comportamento invariato (piccolo test di non-regressione su prezzi/totali).
- Impalcatura vuota di `apps/tavola/` (package.json Next 14, tsconfig con alias a `src/lib/*` puri e a `packages/qr-contracts`, `db/` con migrazioni cloud, docker-compose del Postgres di dev) e di `scripts/bridge/` (entrypoint vuoto).
- Fixture JSON di esempio per ogni contratto (menù reale ridotto, conto con pagamenti) usate da tutti per i test.

Fine fase 0: un commit su `feat/qr-ordering` da cui partono tutte le sessioni.

### Fase 1 — Quattro sessioni in parallelo (worktree separati, ognuna su un suo branch)

| Sessione | Cartelle che tocca (solo queste) | Cosa consegna | Come si prova da sola |
|---|---|---|---|
| **A · Staff locale** | `src/app/settings/**` (pagina Ordini QR), Sala (`src/app/floor-plan`, `src/components/floor-map`), POS/ticket (icona QR, badge pagato online), `src/lib/i18n` | "Apri tavolo" con coperti obbligatori, tab Generale con i 5 interruttori + permesso, stampa/rigenera QR, visibilità online e descrizione piatti | Browser su :3000 (già acceso con `./rms`), righe con `source='qr'` inserite a mano via psql |
| **B · Tavola backend** | `apps/tavola/lib/**`, `apps/tavola/app/api/**`, `apps/tavola/db/**` | sessioni + cookie, carrello condiviso, giri, conto, settings applicati lato API, limiti, `/api/bridge/*`, `PaymentProvider` + provider `mock` + webhook, blocco righe | Test API con le fixture, ponte simulato da script |
| **C · Tavola interfaccia** | `apps/tavola/app/(cliente)/**`, `apps/tavola/components/**`, `apps/tavola/styles/**`, i18n di Tavola | menù con categorie a destra, carrello in basso, variazioni (nascoste se disattive), conto, pagamento (solo modi attivi), stati "tavolo chiuso / modulo spento / in attesa" | Contro un finto backend che serve le fixture (MSW), browser :3100 a larghezza telefono |
| **D · Ponte** | `scripts/bridge/**`, `rms` (avvio/arresto) | pubblica menù/settings/sessioni/conto, applica giri (ricalcolo prezzi, scarto coperto/variazioni non permesse/piatti non disponibili, stampa), registra pagamenti, idempotenza | Contro un finto cloud (server HTTP locale che parla il contratto) + Supabase locale con dati di prova creati e cancellati per id |

Regole per tutte: nessuna modifica a `packages/qr-contracts` (se serve, si chiede qui e lo aggiorno io per tutti); nessun `next dev` su :3000 (Tavola usa :3100, A usa il server `./rms` esistente); dati di test cancellati solo per id creati.

### Fase 2 — Integrazione (qui, in sequenza)
Unisco i quattro branch in `feat/qr-ordering` (cartelle diverse → nessun conflitto atteso), tolgo i finti backend dal percorso reale, faccio la prova completa descritta in **Verifica**, poi una revisione del codice con `/code-review` e il red-team delle API cliente (prezzi manipolati, sessioni chiuse, interruttori spenti). Commit finale e merge solo con il tuo ok.

### Perché così e non per fasi verticali
Le fasi per funzionalità (menù → carrello → pagamenti) toccherebbero ogni volta tutti e tre i pezzi, quindi solo una sessione alla volta. Tagliando per pezzo, con i contratti in mezzo, le quattro sessioni lavorano davvero insieme e il rischio si concentra in due momenti brevi che restano qui: i contratti (fase 0) e l'integrazione (fase 2).

Nota commit: ogni sessione deve fare commit sul proprio branch (serve per unirle); su `feat/qr-ordering` arriva tutto in una volta alla fine, come chiedi di solito.

## File chiave

- Nuovi: `apps/tavola/**`, `scripts/bridge/**`, `supabase/migrations/2026111x_qr_ordering.sql`, `src/app/settings/…/qr` (pagina Ordini QR).
- Modificati: `src/lib/api.ts` (estrarre `sendToKitchen` e `recordPayment` in versioni che accettano un client), Sala (`src/app/floor-plan` / `src/components/floor-map`: "Apri tavolo"), POS/ticket (icona QR, badge pagato online), `rms` (avvio/arresto del ponte), `src/lib/i18n` (chiavi staff it+en).
- Riusati senza modifiche: `src/lib/money.ts`, `src/lib/pos/variation-selection.ts`, `src/lib/pos/bill-preview.ts`, `src/lib/pos/coperto.ts`, `src/lib/printing/*`.

## Verifica

- Unità: test del ponte con prezzi manipolati (il cliente manda importi → ignorati), piatto non disponibile → riga rifiutata, `ack` ripetuto → nessun doppione.
- End-to-end in locale: `./rms start` (già acceso, non avviare un secondo dev su :3000), Tavola su :3100, Postgres cloud in docker, ponte acceso; stampante finta su 127.0.0.1:9101 (ricetta in memoria print-queue). Apri tavolo in Sala → apri `localhost:3100/t/<token>` su due schede (due "telefoni") → carrello condiviso → invia → righe nel POS con icona QR + comanda alla stampante finta → paga alcune righe col provider mock → pagamento registrato in cassa → checkout → il link mostra "Tavolo chiuso".
- `npx tsc --noEmit && npx next lint` su entrambe le app (mai `npm run build` mentre gira dev).

## Decisioni fissate nella Fase 0 (vincolanti per le sessioni)

- **Contratti**: `packages/qr-contracts/src/*` (workspace `@rms/qr-contracts`). Esempi validi in `packages/qr-contracts/fixtures/*.json`, verificati da `packages/qr-contracts/contracts.test.ts`.
- **Soldi**: importi del conto in **euro** come nel DB (così `money.ts` e `bill-preview.ts` girano senza conversioni); importo da addebitare online in **centesimi** (`...Cents`).
- **Pagamento → cassa**: `items` → kind `items` con le righe segnate pagate; `full`/`even` → kind `even`; sempre `method = 'online'`, `external_id` = id pagamento cloud (unico nel DB), `autoCheckout: false` (`recordPaymentWith` in `src/lib/orders/server-ops.ts`). Conto cambiato nel frattempo → si registra comunque e si risponde `recorded_with_mismatch`.
- **Giri**: il ponte usa `appendRound(sb, orderId, lines, "qr")` (mai apre ordini) e scrive `qr_applied_rounds` per l'idempotenza; la stampa passa da `POST {QR_PRINT_URL}/api/print/order` con gli id appena inseriti.
- **Tavoli offerti ai clienti**: solo il conto intero del tavolo (`subtable` null); le divisioni 12A/12B non hanno QR.
- **Schema cloud**: `apps/tavola/db/migrations/0001_init.sql` (+ `npm run db:up` / `db:migrate` in `apps/tavola`, Postgres dev su 127.0.0.1:54400).
- **Codice condiviso**: Tavola importa da `@/lib/...` (alias su `../../src`) solo moduli puri; la regola ESLint di `apps/tavola` blocca Supabase, `@/lib/api` e `@/lib/orders/*`.
- **Test**: `npm test` dalla radice (vitest 1.6, un'unica config per src, ponte, contratti, Tavola). Typecheck: `npx tsc --noEmit` alla radice (esclude `apps/`) e in `apps/tavola`.
- **Dipendenze**: nessuna sessione aggiunge pacchetti (eviterebbe conflitti su `package-lock.json`): se serve, si chiede alla sessione coordinatrice.
- **Porte**: :3000 = app staff dell'utente (`./rms`), mai toccarla. Nei worktree ogni app ha il suo `.next`, quindi: sessione A prova l'app staff su **:3001** (`npx next dev -p 3001`), Tavola su **:3100**, finto cloud del ponte su **:3199**.
