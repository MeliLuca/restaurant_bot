# Conformità GDPR — analisi e piano di lavoro (novembre 2026)

> **Cos'è questo documento.** È un'analisi tecnica del codice di `order_system` (gestionale staff + app clienti "Tavola" + ponte), con i compiti da assegnare agli agenti. **Non è una consulenza legale.** Il software da solo non rende il locale conforme: il titolare del trattamento è il ristorante, e una parte del lavoro (informative, registro, contratti con i fornitori, scelte sui tempi di conservazione) spetta a lui o al suo consulente. Quella parte è nella traccia **B**.
>
> Riferimenti: Reg. (UE) 2016/679 (GDPR), D.lgs. 196/2003 come modificato dal D.lgs. 101/2018, L. 300/1970 art. 4 (Statuto dei lavoratori), art. 122 Codice privacy / Dir. 2002/58 (cookie).
>
> Si collega all'audit tecnico [`docs/audit/2026-11-audit.md`](../audit/2026-11-audit.md): dove un punto c'è già, qui lo cito per ID (C1, A1, M10, M12…) invece di riscriverlo.

## 0. Verdetto

**Il progetto oggi non è conforme**, per tre motivi principali:

1. **Sicurezza (art. 5.1.f, 25, 32).** Chiunque sia sulla rete dello staff legge, modifica e cancella tutti i dati personali (prenotazioni con telefono e note, clienti dell'asporto, chat dello staff, conversazioni con l'AI) con la chiave pubblica di Supabase. Nessuna tabella ha RLS, la chiave `anon` ha CRUD completo e il server ascolta su `0.0.0.0` (audit C1). In più, chiunque in LAN può **reimpostare il PIN di qualsiasi utente**: `set_user_pin` è `security definer` e non controlla chi la chiama (vedi G-02).
2. **Conservazione illimitata (art. 5.1.e).** Nessun dato personale viene mai cancellato o anonimizzato: prenotazioni, lista d'attesa, nomi dell'asporto, sessioni e pagamenti in cloud, chat e conversazioni AI restano per sempre.
3. **Trasparenza e diritti (art. 12-22).** Non c'è nessuna informativa (né per i clienti né per lo staff) e non c'è modo di trovare, esportare o cancellare i dati di una persona che lo chiede.

**Già a posto** (da non rompere):
- PIN salvati con bcrypt; la colonna `pin_hash` non è leggibile via REST (`20260611000000_staff_roles.sql:24-27`).
- Il DB cloud di Tavola, per progetto, non contiene staff, PIN, incassi storici né anagrafiche clienti (`docs/superpowers/specs/2026-11-10-qr-ordering-design.md:30`).
- Tavola non salva dati di carta: solo `provider` e `provider_ref` (`apps/tavola/db/migrations/0001_init.sql:109`).
- Il cookie `tavola_s` è firmato, `HttpOnly`, `SameSite=Lax`, dura 12 ore (`apps/tavola/lib/cookie.ts:9`): è un cookie tecnico, non serve un banner di consenso.
- Gli IP in `rate_limits` vengono cancellati dopo 10 minuti (`apps/tavola/lib/rate-limit.ts:26`, chiamata a campione in `lib/bridge/handlers.ts:215`).
- L'assistente AI usa un modello locale (Ollama su `127.0.0.1`), quindi nessun dato esce dal locale (finché `OLLAMA_HOST` non viene cambiato: vedi G-13).
- I font di Tavola usano `next/font/google`, che li scarica al momento della build e li serve dal proprio dominio: il telefono del cliente non contatta Google (da confermare nella build di produzione, vedi G-12).
- L'estrattore AI tratta le allergie con cautela e le passa sempre allo staff (`src/lib/ai/order/extract.ts:36`).

**Sulle "ultime specifiche".** Ad oggi (16 novembre 2026) il GDPR in vigore è quello del 2016. La parte GDPR del pacchetto **Digital Omnibus** (proc. 2025/0360(COD)) è **ancora una proposta**: il Consiglio ha fissato la sua posizione il 21 ottobre 2026, il Parlamento non ancora, e l'entrata in vigore non è prevista prima del 2027. Tra le modifiche discusse: notifica dei data breach da 72 a 96 ore, una nuova definizione di dato personale (che secondo le fonti il Consiglio non avrebbe accolto) e lo spostamento delle regole sui cookie nel GDPR. **Da verificare** sulle fonti ufficiali (comunicato del Consiglio, Legislative Observatory) prima di adeguarsi. Nessun compito di questo piano dipende dall'Omnibus. Se verrà approvato, i punti da rivedere sono G-17 (tempi di notifica) e G-09 (informativa cookie).
Secondo le stesse fonti la parte AI dell'Omnibus è già legge (indicata come Reg. (UE) 2026/1744, **da verificare**) ma non modifica il GDPR. Anche la data del 21 ottobre è **da verificare**.
Fonti secondarie consultate il 16/11/2026: [Acompli](https://acompli.ie/news/digital-omnibus-gdpr-cookies-status-september-2026/), [TruePrivacy](https://trueprivacy.io/blog/gdpr-digital-omnibus-council-mandate), [technology.org](https://www.technology.org/2026/11/10/gdpr-changes-digital-omnibus-council-position/), [Lydian](https://www.lydian.be/en/news-insights/digital-omnibus-gdpr-update).

---

## 1. Inventario dei dati personali

Legenda basi giuridiche: **contr.** = art. 6.1.b (contratto/misure precontrattuali); **obbl.** = 6.1.c (obbligo di legge, es. fiscale); **leg.** = 6.1.f (interesse legittimo); **art. 9** = dato particolare (salute).

| Dove (tabella.colonna) | Interessato | Finalità | Base | Conservazione oggi | Proposta (da confermare in B-04) | Dove vive |
|---|---|---|---|---|---|---|
| `reservations.customer_name`, `phone`, `party_size`, `reserved_at` | cliente | gestire la prenotazione | contr. | per sempre | anonimizzare 30 gg dopo la data | LAN |
| `reservations.notes` | cliente | esigenze del tavolo; il placeholder invita a scrivere **allergie** (`src/lib/i18n/dictionaries.ts:162`) | contr. + **art. 9.2.a** (consenso esplicito) se ci sono dati di salute | per sempre | svuotare il giorno dopo la data | LAN |
| `reservations.tag_ids` (es. tag tavolo/esigenze) | cliente | assegnazione tavolo | contr. | per sempre | come la prenotazione | LAN |
| `waitlist.customer_name`, `phone`, `notes` | cliente | lista d'attesa serale | contr. | per sempre | anonimizzare a fine giornata | LAN |
| `orders.customer_name` (asporto), `parent_order_id` | cliente | chiamare il cliente al banco | contr. | per sempre, legato all'ordine | anonimizzare dopo 24-48 h; l'ordine e gli importi restano (obbligo fiscale) | LAN |
| `order_items.notes`, `custom_name`, `line_notes` | cliente (indiretto) | istruzioni alla cucina, possono contenere allergie | contr. / art. 9 | per sempre | svuotare le note libere dopo la chiusura del conto (le note rapide predefinite non sono dati personali) | LAN |
| `delivery_labels.name` | cliente (se è un nome) | etichette asporto salvate | contr. | per sempre | rivedere: se sono nomi di persone, scadenza | LAN |
| `print_jobs.label`, `payload` (scontrino ESC/POS già renderizzato, `bytea`: contiene nomi asporto e note) | cliente | coda di stampa | contr. | per sempre | cancellare i job stampati dopo 7 gg | LAN |
| `app_users.name`, `pin_hash`, `role_id` | dipendente | accesso al gestionale | contr. di lavoro | finché esiste | finché il rapporto + periodo breve | LAN |
| `orders.opened_by`, `order_payments.created_by` | dipendente | tracciabilità di chi ha aperto/incassato | leg. / obbl. | per sempre | come i documenti contabili | LAN |
| `staffPerformance` (incasso per cameriere, `src/lib/analytics/aggregate.ts:361`) | dipendente | statistiche | **art. 88 + Statuto art. 4** | calcolato al volo | vedi G-14 | LAN |
| `messages.body` (chat staff), `chat_reads` | dipendente | comunicazione interna | leg. | per sempre | 90 gg | LAN |
| `ai_conversations`, `ai_messages.content` | dipendente (+ clienti citati) | assistente AI | leg. | per sempre | 30 gg | LAN |
| `rms-auth` in `localStorage` (id, nome, ruolo, permessi) | dipendente | sessione sul dispositivo | tecnico | finché non si esce | invariato, ma vedi G-01 | browser staff |
| `table_sessions`, `devices.label` (nome digitato dal cliente, `apps/tavola/lib/guest/handlers.ts:62-66`), `cart_lines`, `rounds`, `round_lines` | cliente | ordine dal tavolo | contr. | per sempre | cancellare 24 h dopo `closed_at` | **cloud** |
| `payments` (Tavola) | cliente | pagamento online | contr. / obbl. | per sempre | riconciliazione, poi cancellare dopo 90 gg (la copia contabile resta in LAN in `order_payments`) | **cloud** |
| `rate_limits.key` (contiene l'IP) | cliente | anti-abuso | leg. | 10 min ✅ | invariato | **cloud** |
| `tavola_s` (cookie) | cliente | sessione al tavolo | tecnico | 12 h ✅ | invariato | telefono cliente |
| log di `next` / ponte (`rms:23-26`), log dell'hosting di Tavola | entrambi | debug | leg. | non definito | rotazione + scadenza (G-15) | LAN + hosting |
| `restaurant_settings.address`, `phone`, `vat_number` | il locale (persona giuridica) | intestazione scontrino | — | — | non è un dato personale (salvo ditta individuale) | LAN |

---

## 2. Traccia A — compiti di codice per gli agenti

### Regole per tutti gli agenti

- Lavorare su un branch per compito (`claude/gdpr-<id>-…`), niente push né merge senza l'ok del titolare.
- **Non avviare un secondo `next dev` su :3000** se `./rms` è acceso (vedi memoria del progetto).
- Ogni nuova stringa va in **entrambe** le lingue (`src/lib/i18n`, `apps/tavola/client/i18n`).
- Ogni migrazione nuova va in `supabase/migrations/` (LAN) o in `apps/tavola/db/migrations/` (cloud), mai modificando quelle esistenti.
- **Non cancellare mai ordini, righe o pagamenti**: c'è un obbligo di conservazione fiscale (10 anni, art. 2220 c.c.). Si **anonimizzano** le colonne personali (`customer_name`, `phone`, `notes`) e si lasciano importi, date e righe.
- **Non aggiungere caselle di consenso** per prenotazione, lista d'attesa o asporto: la base è il contratto, non il consenso. L'unica eccezione è G-06 (dati di salute).
- **Niente banner cookie**: i cookie e il `localStorage` usati sono tecnici. Serve solo l'informativa (G-09, G-10).
- **Base di partenza**: creare i branch da una base in cui i branch della Fase 0 dell'audit (§11) sono già uniti, perché alcuni toccano gli stessi file (`apps/tavola/next.config.mjs`, `scripts/bridge/config.ts`).
- I test **non devono toccare il DB vivo del locale** (audit M4): usare dati con prefisso e cancellarli per id.
- Formato: ogni compito ha **ID, articolo, dove, cosa fare, criterio di accettazione, dipendenze**. Dimensione: **S** (< ½ giornata), **M** (1-2 giorni), **L** (più giorni, va spezzato).
- ⛔ = bloccato da una decisione del titolare (traccia B).

### Fase 1 — Sicurezza urgente (art. 32)

#### G-01 — Autenticazione staff reale e RLS · art. 5.1.f, 25, 32 · **L** · fase a sé, serve approvazione del piano
- **Dove**: `supabase/migrations/20260611150000_api_grants.sql` (CRUD completo ad `anon` su tutte le tabelle, anche quelle future), `20260610000000_initial_schema.sql:82-94` (RLS commentata), `src/components/auth/auth-gate.tsx` e `src/stores/auth-store.ts:19-25` (la sessione e i **permessi** sono in `localStorage`: chiunque li riscrive dalla console), `rms:116` (`-H 0.0.0.0`). È il fix 4 dell'audit C1.
- **Cosa fare** (va prima scritto un piano con `superpowers:writing-plans`, poi approvato):
  1. Login con PIN lato server: una route `/api/auth/pin` verifica il PIN e restituisce un JWT di Supabase firmato col segreto dello stack, con `app_user_id` e i permessi nei claim, in un cookie `HttpOnly`. Il client non decide più i permessi.
  2. Revocare i grant di `anon` su tutte le tabelle con dati personali o di denaro. `anon` tiene al massimo la lettura di ciò che serve alla schermata di blocco (lista nomi staff attivi).
  3. Attivare RLS tabella per tabella, partendo da `app_users`, `reservations`, `waitlist`, `orders`, `order_payments`, `messages`, `ai_*`; policy basate sui permessi del claim (es. `manage_reservations`).
  4. Le route `/api/print/*` e `/api/ai/*` richiedono il cookie di sessione (oggi nessun `middleware.ts`).
  5. Il realtime (`messages`, `reservations`, `waitlist`, `ai_conversations`, ecc. sono nella publication) deve rispettare RLS: verificare che un client `anon` non riceva più gli eventi.
- **Accettazione**: con la sola chiave pubblica `GET /rest/v1/reservations`, `/messages`, `/ai_messages` → 401/vuoto; un utente senza `manage_reservations` non legge le prenotazioni neanche via REST; tutti i flussi esistenti (cassa, `/m`, `/kitchen`, ponte) funzionano; test e2e del modulo QR verde.
- **Dipendenze**: G-02 può andare prima, da solo. Il ponte usa la service key locale e non è toccato.

#### G-02 — Chiunque in LAN può reimpostare o indovinare i PIN · art. 32 · **M**
- **Dove**:
  - `supabase/migrations/20260611000000_staff_roles.sql:30` (`verify_user_pin`), `:42` (`create_app_user`), `:59` (`set_user_pin`): tutte `security definer`, eseguibili da `PUBLIC` (default di Postgres, nessun `revoke execute`), senza controllo su chi chiama né limite di tentativi. Il PIN è di 4 cifre: 10.000 combinazioni.
  - `20260611150000_api_grants.sql`: `anon` ha anche **INSERT/UPDATE diretti su `app_users`, compresa `pin_hash`** (audit C1); il revoke riguarda solo la SELECT. Basta un `PATCH /rest/v1/app_users` con un hash bcrypt fatto in casa.
  - Il client chiama le tre RPC direttamente con la chiave pubblica (`src/lib/staff-api.ts:31`, `:71`, `:91`), quindi un revoke senza il punto 1 qui sotto **blocca il login**.
- **Cosa fare, in quest'ordine**:
  1. Route server `/api/auth/verify-pin`, `/api/staff/create`, `/api/staff/set-pin` che usano una service key **solo lato server** (variabile senza `NEXT_PUBLIC_`). Finché non c'è G-01, create/set-pin chiedono nel corpo anche id e PIN di chi esegue l'operazione, e la route verifica che abbia `manage_staff`. Aggiornare `src/lib/staff-api.ts` per usare le route.
  2. Migrazione: `revoke execute on function verify_user_pin(uuid, text), create_app_user(text, uuid, text), set_user_pin(uuid, text) from public, anon, authenticated;` e `revoke insert, update on app_users from anon, authenticated;` con, se servono alla UI, grant di colonna solo su `name, role_id, is_active` (mai `pin_hash`).
  3. Tabella `pin_attempts (user_id, failed_at)` usata dalla route: dopo 5 errori in 10 minuti, blocco di 5 minuti per quell'utente, con messaggio IT/EN nella schermata di blocco.
  4. Facoltativo, se non rallenta la sala: PIN di 6 cifre.
- **Accettazione**: con la chiave pubblica, `POST /rest/v1/rpc/set_user_pin` e `PATCH /rest/v1/app_users?id=eq.<id>` con `pin_hash` → errore di permesso; il 6° PIN sbagliato di fila viene rifiutato anche se giusto; login, creazione utente e cambio PIN dalle Impostazioni funzionano su cassa e `/m`.
- **Dipendenze**: nessuna. È un sottoinsieme di G-01 da fare subito; G-01 poi sostituisce la verifica "PIN di chi esegue" con il claim della sessione.

#### G-03 — Cifratura in transito sulla LAN · art. 32.1.a · **M** · ⛔ (dipende dall'hardware di produzione, audit §11)
- **Dove**: il gestionale e l'API Supabase sono serviti in `http://` sulla LAN: PIN e dati passano in chiaro sul Wi-Fi dello staff.
- **Cosa fare**: reverse proxy locale (es. Caddy) con certificato interno per `:3000` e `:54321`; aggiornare `NEXT_PUBLIC_SUPABASE_URL` e la PWA; documentare l'installazione del certificato sui tablet.
- **Accettazione**: dal telefono di un cameriere il gestionale si apre in `https://` senza avvisi; `http://` reindirizza.
- **Dipendenze**: firewall e credenziali di C1 (punti 2 e 3) vanno fatti sulla macchina definitiva.

#### G-04 — Backup cifrati e rispettosi della conservazione · art. 32.1.b-c · **S**
- **Dove**: non esiste nessun backup (`rms` non ne fa); un guasto del disco perde tutti i dati (anche quelli fiscali).
- **Cosa fare**: comando `./rms backup` → `pg_dump` cifrato (es. `age`/`gpg`) in una cartella configurabile, rotazione a 30 giorni; comando `./rms restore` documentato. I backup più vecchi della rotazione vanno cancellati, così un dato anonimizzato non resta per sempre in un backup.
- **Accettazione**: un restore su un DB vuoto riproduce i dati; un file di backup non si legge senza la chiave; i file oltre 30 giorni spariscono.

### Fase 2 — Conservazione e minimizzazione (art. 5.1.c, 5.1.e, 25)

#### G-05 — Job di anonimizzazione nel DB del locale · art. 5.1.e · **M** · ⛔ tempi esatti (B-04)
- **Dove**: nessuna pulizia su `reservations`, `waitlist`, `orders` (asporto), `order_items.notes`, `messages`, `ai_*`, `print_jobs`.
- **Cosa fare**:
  1. Tabella singleton `privacy_settings` con i giorni di conservazione per categoria (valori iniziali dalla colonna "Proposta" dell'inventario), modificabile in Impostazioni → Privacy con un nuovo permesso `manage_privacy`.
  2. Funzione `privacy_purge()` (`security definer`) che: imposta `customer_name = 'Cliente anonimo'`, `phone = null`, `notes = null` su prenotazioni e lista d'attesa scadute; sostituisce `orders.customer_name` dell'asporto scaduto con `'Asporto #<delivery_number>'` (rispettare il vincolo `orders_target_check` e l'indice unico dei nomi aperti: si toccano solo ordini **non** aperti); svuota `order_items.notes` / `custom_name` liberi su ordini chiusi da più di N giorni; cancella `messages`, `ai_messages`/`ai_conversations` e `print_jobs` scaduti.
  3. Esecuzione: `pg_cron` se disponibile nello stack locale, altrimenti all'avvio di `./rms start` e ogni notte dal ponte o da un piccolo job in `rms`. Registrare ogni esecuzione (quante righe per tabella) in `privacy_purge_log`.
- **Accettazione**: test su dati di prova datati nel passato: dopo `privacy_purge()` i nomi/telefoni/note sono spariti, importi e righe degli ordini sono invariati, le statistiche di `/analytics` danno gli stessi totali di prima.

#### G-06 — Allergie e dati di salute nelle note · art. 9, 25 · **M** · ⛔ scelta B-05
- **Dove**: il placeholder delle note prenotazione suggerisce di scrivere allergie (`src/lib/i18n/dictionaries.ts:162`, `:1921`); le note riga in cucina possono contenerle; Tavola dovrà chiederle (audit M10).
- **Cosa fare** (opzione consigliata, da confermare):
  1. Togliere "Allergie" dal placeholder delle note libere della prenotazione.
  2. Aggiungere un campo separato `reservations.dietary_notes` con un flag `dietary_consent_at` (consenso esplicito, raccolto a voce/al telefono e spuntato dallo staff, con testo breve mostrato a schermo da leggere al cliente). Senza flag il campo non si salva.
  3. `dietary_notes` svuotato dal job G-05 il giorno dopo la data della prenotazione.
  4. Le note riga in cucina restano libere (servono a servire il piatto in sicurezza: art. 9.2.a con consenso implicito nell'ordine è debole; la scelta resta al titolare in B-05) ma vengono svuotate da G-05 alla chiusura del conto.
- **Accettazione**: una prenotazione con allergia senza consenso spuntato non salva il campo; il giorno dopo il campo è vuoto; IT/EN presenti.

#### G-07 — Pulizia del DB cloud di Tavola · art. 5.1.e · **S**
- **Dove**: `apps/tavola/db/migrations/0001_init.sql`: nel codice (`apps/tavola/lib`, `scripts/bridge`) le uniche `delete` riguardano `rate_limits`, le righe del carrello e i dispositivi quando il QR viene rigenerato (`lib/bridge/handlers.ts:106`). Nulla cancella le sessioni chiuse: `table_sessions`, `devices` (contiene il nome digitato dal cliente), `cart_lines`, `rounds`, `round_lines`, `bill_snapshots`, `payments`.
- **Cosa fare**: funzione `pruneClosedSessions(sql)` chiamata come `pruneRateLimits` (`lib/bridge/handlers.ts:215`): cancella le sessioni chiuse da più di 24 h (le tabelle figlie vanno in cascata); `payments` con `on delete cascade` sparirebbero, quindi prima di cancellare verificare che il pagamento sia `recorded_at is not null` (già registrato in cassa) o più vecchio di 90 giorni.
- **Accettazione**: test in `lib/` con una sessione chiusa 25 h fa → sparita; una sessione con un pagamento non ancora registrato in cassa → resta.

#### G-08 — Minimizzazione dei nomi sui telefoni · art. 5.1.c · **S**
- **Dove**: `devices.label` accetta qualsiasi nome digitato ed è mostrato a tutti i telefoni del tavolo ("aggiunto da …").
- **Cosa fare**: limite a 20 caratteri, hint "Un nome o un soprannome, facoltativo"; default "Telefono N" invariato.
- **Accettazione**: un nome di 50 caratteri viene troncato/rifiutato; senza nome si vede "Telefono N".

### Fase 3 — Trasparenza (art. 12-14)

#### G-09 — Informativa nell'app Tavola · art. 13 · **S** · ⛔ testo (B-01)
- **Dove**: nessun link privacy (`grep -i privacy` vuoto); già previsto in audit M10.
- **Cosa fare**: pagina `/privacy` in Tavola (IT/EN) che legge il testo da `settings_snapshot` (pubblicato dal ponte, modificabile in Impostazioni → Ordini QR) con un fallback statico; link fisso in benvenuto, carrello e pagina del conto. Sezione "Cookie": solo `tavola_s`, tecnico, 12 h.
- **Accettazione**: link visibile senza scorrere nella schermata di benvenuto; la pagina si apre anche a tavolo chiuso.

#### G-10 — Informativa e campo "titolare" nel gestionale · art. 13 · **S** · ⛔ testo (B-01, B-06)
- **Cosa fare**: in Impostazioni → Privacy: dati del titolare (nome, contatto privacy), testo dell'informativa clienti e di quella per i dipendenti; pulsante "Stampa informativa" (per esporla in sala o consegnarla) con il motore di stampa esistente; riga facoltativa in fondo al conto ("Informativa privacy: chiedi al personale / <url>").
- **Accettazione**: il testo salvato si stampa; la riga sul conto si accende/spegne da Impostazioni.

### Fase 4 — Diritti degli interessati (art. 15-21)

#### G-11 — Strumento "Richieste privacy" · art. 15, 16, 17, 20 · **M** · dopo G-01 e G-05
- **Cosa fare**: pagina Impostazioni → Privacy → Richieste (permesso `manage_privacy`):
  1. Ricerca per nome e/o telefono su `reservations`, `waitlist`, `orders` (asporto), `delivery_labels`; per i dipendenti per `app_users.id` su `messages`, `ai_*`, `opened_by`.
  2. **Esporta** (art. 15/20): JSON + PDF stampabile di quello che c'è.
  3. **Correggi** (art. 16): modifica dei campi trovati.
  4. **Cancella/anonimizza** (art. 17): stessa logica di G-05 sui record selezionati, con conferma. Mai cancellare importi.
  5. Registro delle richieste (`privacy_requests`: data, tipo, chi l'ha gestita, esito), per rispettare il termine di un mese (art. 12.3).
- **Accettazione**: con dati di prova, una ricerca per telefono trova prenotazioni e lista d'attesa; dopo "Cancella" il telefono non si trova più e i totali di `/analytics` non cambiano.

### Fase 5 — Lavoratori, fornitori, registri

#### G-12 — Nessuna richiesta a terzi dal telefono del cliente · art. 44, 5.1.c · **S** · da fare insieme al task 7a dell'audit (M12), non come lavoro separato
- **Cosa fare**: nella build di produzione di Tavola, verificare con il browser (lista richieste di rete) che non ci siano richieste a host esterni (font, CDN, analytics); `photo_url` dei piatti deve puntare al dominio di Tavola o a uno storage con DPA (vedi B-03). Aggiungere la CSP di audit M12 con `default-src 'self'` così una richiesta esterna viene bloccata e si nota.
- **Accettazione**: elenco richieste di rete sul menù e sul conto: solo il dominio di Tavola (+ il provider di pagamento al checkout).

#### G-13 — L'AI non deve uscire dal locale per errore · art. 28, 44 · **S**
- **Dove**: `src/lib/ai/config.ts:50` (`OLLAMA_HOST` libero).
- **Cosa fare**: all'avvio, se `OLLAMA_HOST` non è `localhost`/`127.0.0.1`/IP privato, rifiutare di partire salvo `AI_ALLOW_REMOTE_HOST=1`, con un avviso nel log che serve un DPA col fornitore.
- **Accettazione**: con `OLLAMA_HOST=https://api.esempio.com` l'assistente resta spento e il log spiega perché.

#### G-14 — Statistiche per cameriere · art. 88, Statuto art. 4 · **S** · ⛔ B-07
- **Dove**: `src/lib/analytics/aggregate.ts:361` (`staffPerformance`, incasso per cameriere), `orders.opened_by`.
- **Cosa fare**: mettere la sezione dietro un permesso dedicato `view_staff_stats` (non dato a nessuno di default) e un interruttore in Impostazioni → Privacy, spento di default, con testo che ricorda l'informativa ai dipendenti. **Non** togliere `opened_by`: serve alla tracciabilità degli incassi.
- **Accettazione**: con l'interruttore spento la tabella per cameriere non appare a nessuno; acceso, solo a chi ha `view_staff_stats`.

#### G-15 — Log con scadenza e senza dati personali · art. 5.1.c-e · **S**
- **Dove**: `rms:23-26` (`next.log`, `bridge.log` crescono per sempre); `apps/tavola/lib/http.ts:55` e `lib/payments/service.ts:201` stampano l'intero errore (può contenere righe con nomi); `scripts/bridge/util.ts:61`.
- **Cosa fare**: rotazione dei log in `rms` (es. al riavvio, tenere 14 file/giorni); nei `console.error` stampare codice e messaggio, non oggetti con dati di riga o nomi.
- **Accettazione**: dopo 15 avvii restano al massimo 14 log; un errore di pagamento nel log non contiene nomi o note.

#### G-16 — Registro delle attività di trattamento in forma di file · art. 30 · **S** · ⛔ B-02
- **Cosa fare**: generare `docs/gdpr/registro-trattamenti.md` partendo dall'inventario §1 (finalità, categorie, destinatari, trasferimenti, termini, misure), lasciando in evidenza i campi che deve compilare il titolare. È una bozza per lui, non il registro definitivo.
- **Accettazione**: ogni riga dell'inventario compare nel registro.

#### G-17 — Supporto alla gestione dei data breach · art. 33-34 · **S**
- **Cosa fare**: `docs/gdpr/procedura-data-breach.md` (cosa fare entro 72 h, chi avvisare, modello di notifica al Garante) e una tabella `privacy_incidents` con una pagina minima in Impostazioni → Privacy per annotarli. Se l'Omnibus porterà i termini a 96 h, aggiornare il documento.
- **Accettazione**: la procedura indica i passi e i tempi; un incidente si registra e si rilegge.

### Ordine consigliato

1. **Subito, senza attese**: G-02 (prima di tutti), G-04, G-13, G-15, G-08.
2. **Dopo le scelte del titolare B-04/B-05**: G-05, G-06, G-07.
3. **Fase a sé con piano approvato**: G-01 (e G-03 quando c'è l'hardware).
4. **Dopo B-01**: G-09, G-10.
5. **Dopo G-01 + G-05**: G-11.
6. **In parallelo, piccoli**: G-12, G-14, G-16, G-17.

Compiti indipendenti (file diversi) che si possono dare ad agenti in parallelo: G-02 (migrazioni + lock screen), G-04 (`rms`), G-07 + G-08 (`apps/tavola/lib`), G-13 (`src/lib/ai`), G-15 (`rms` + log: **conflitto con G-04 su `rms`**, farli in serie).

---

## 3. Traccia B — cose che spettano al titolare (non al codice)

| ID | Cosa | Perché | Sblocca |
|---|---|---|---|
| B-01 | Far scrivere da un consulente le **informative** per clienti (sala, telefono, Tavola) e per dipendenti | art. 13-14 | G-09, G-10 |
| B-02 | **Registro dei trattamenti** (art. 30): una piccola impresa può esserne esentata solo se il trattamento è occasionale e senza dati art. 9; prenotazioni quotidiane e allergie lo rendono consigliabile | art. 30.5 | G-16 |
| B-03 | **Contratti con i fornitori** (DPA, art. 28): hosting di Tavola e del suo DB (scegliere **regione UE**), provider di pagamento (spesso titolare autonomo per i dati di carta: verificare), eventuale storage delle foto | art. 28, 44-46 | messa online di Tavola |
| B-04 | Decidere i **tempi di conservazione** di ogni riga dell'inventario (la colonna "Proposta" è un punto di partenza). Non risulta un provvedimento del Garante specifico per le prenotazioni dei ristoranti: vale il principio "non più del necessario" | art. 5.1.e | G-05, G-07 |
| B-05 | Decidere come trattare le **allergie**: campo dedicato con consenso esplicito (consigliato) oppure non registrarle e dirle solo a voce | art. 9 | G-06 |
| B-06 | Nominare un **referente privacy** interno; valutare (non è obbligatoria in automatico) la necessità di un **DPO**: per un singolo ristorante di norma non serve | art. 37 | G-10 |
| B-07 | Statistiche per cameriere: decidere se usarle; se sì, informativa ai dipendenti ed eventuale accordo sindacale/autorizzazione ex art. 4 Statuto | art. 88 | G-14 |
| B-08 | Valutare se serve una **DPIA**: di solito no per questo uso; diventa da rifare se si aggiungono profilazione clienti, marketing, videosorveglianza o un'AI esterna | art. 35 | — |
| B-09 | Rete: Wi-Fi ospiti separato (già dichiarato, da verificare), firewall e password dello stack sulla macchina definitiva | art. 32, audit C1 | G-01, G-03 |
| B-10 | Formare lo staff: non scrivere dati sensibili nelle note libere, non fotografare documenti, come rispondere a una richiesta privacy | art. 29, 32.4 | — |
| B-11 | Marketing (newsletter, SMS di promemoria, recensioni): oggi **non esiste** nel software. Se lo si vuole, serve un consenso separato e un nuovo compito | art. 6.1.a, 7 | — |

---

## 4. Limiti di questa analisi

- Fatta leggendo codice, migrazioni e documenti; non ho provato gli attacchi su DB vivo (quelli di C1 li ha verificati l'audit di novembre).
- Non ho visto: la configurazione reale della rete, il contratto con l'hosting di Tavola (non ancora scelto), il provider di pagamento reale, eventuali log dell'hosting.
- I tempi di conservazione proposti sono indicativi. Quello fiscale (10 anni per i documenti contabili) va confermato dal commercialista.
- Le informazioni sul Digital Omnibus vengono da fonti secondarie (blog e siti di settore) e vanno controllate sulle fonti ufficiali UE.
