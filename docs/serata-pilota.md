# Serata pilota — produzione separata dallo sviluppo

## Come è fatto

| | Sviluppo | Produzione (serata) |
|---|---|---|
| Comandi | `./rms start` / `./rms dev` / `./rms stop` | `./rms prod …` |
| App | http://IP:**3001** | http://IP:**3000** (telefoni e APK) |
| Database | `supabase/` (porte 543xx), dati di prova | `deploy/prod/` (porte 553xx), progetto `rms_prod` |
| Compilazione | `.next` | `.next-prod-a` / `.next-prod-b` (a turno) |
| Variabili | `.env.local` | `deploy/prod/prod.env` (vince su `.env.local`) |
| QR / Assistente AI | come configurati | **spenti** |
| Stampanti | tutte disattivate (non stampa in cucina) | da attivare sul posto |
| Backup | — | automatico ogni 15 min in `backups/prod/` |

Le migrazioni sono le stesse per i due DB (`deploy/prod/supabase/migrations` è un link). Un `db reset`
lanciato nel progetto o in un worktree tocca solo lo sviluppo. **Sulla produzione mai `db reset`.**

Il DB di produzione è partito (10/12/2026) come copia della configurazione dello sviluppo: listino,
categorie, ingredienti, tavoli (anche 901–916 del Giardino), mappe, regole di unione, etichette,
impostazioni, stampante, staff. Niente ordini, conti, prenotazioni, chat o code di stampa; tutti i
tavoli liberi.

## Branch git

- **`dev`**: si lavora qui (è il vecchio `feat/suggeritore-variazioni`).
- **`prod`**: il commit in servizio. Lo sposta da solo `./rms prod start/deploy/rollback`; se in servizio ci
  sono modifiche non committate resta dov'è e lo dice. Il push è a mano: `git push origin dev prod`.
- L'app Android si compila da `feat/android-shell`.
- Restano **solo in locale**: `feat/qr-ordering`, `claude/qr-*` e le correzioni Fase 0 (`claude/fase0-*`).
  Il codice QR è già dentro `dev`/`prod`, spento.

## Prima della serata, al locale

1. **Rete**: collega il Mac alla rete **dello staff** del locale (mai il Wi-Fi ospiti: DB e Studio sono
   raggiungibili in rete con le credenziali di default); nel router **prenota l'IP del Mac** (DHCP reservation).
   L'IP è scritto dentro l'app compilata: se cambia, i telefoni non vedono più i dati.
   Aggiorna anche `.env.local` (`NEXT_PUBLIC_SUPABASE_URL=http://NUOVO-IP:54321`) e `./rms dev`, altrimenti
   lo sviluppo non carica dati e non puoi provare le correzioni (il check lo segnala).
2. `./rms prod start`: se l'IP è cambiato ricompila da solo (2-3 minuti).
   Se rileva l'IP sbagliato (VPN, cavo della stampante…), scrivilo in `deploy/prod/prod.env` → `RMS_PROD_IP`.
3. **Stampante**: collegala allo switch/router del locale (non più col cavo diretto al Mac) con un IP della
   stessa rete. In Impostazioni → Stampanti aggiorna l'IP, **attivala** e fai una stampa di prova.
   Prova anche carta finita e coperchio aperto: devono comparire le comande in attesa.
4. **Staff**: crea i camerieri veri con i loro PIN. Gli utenti demo Ava / Harper / Sam hanno i PIN del seed
   (1234 / 1111 / 2222): cambiali o eliminali.
5. **Telefoni**: APK o browser su `http://IP-DEL-MAC:3000`, carichi, schermo che non si spegne subito.
6. **Mac**: in carica, coperchio aperto, VPN spenta. Finché l'app è accesa il Mac non va in stop (caffeinate).
7. `./rms prod check`: deve finire con ✅ (controlla rete, DB raggiungibile dai telefoni, stampanti, corrente, backup).

## Durante la serata: correggere al volo

1. Modifica il codice e provalo sullo **sviluppo** (`./rms dev` per vedere le modifiche subito, porta 3001,
   DB di prova, non stampa in cucina).
2. `./rms prod deploy`: backup del DB → migrazioni nuove → compila mentre la versione attuale serve →
   scambia (circa 1 secondo di stop). Se la compilazione fallisce non cambia niente (né app né DB), ma la
   versione di due deploy fa non è più disponibile per il rollback; se la nuova versione non parte torna da
   sola alla precedente. Compila quello che c'è nella cartella, anche senza commit.
3. Qualcosa non va dopo l'aggiornamento: `./rms prod rollback` (le migrazioni del DB restano).

Una migrazione nuova va provata prima sul DB di sviluppo (`npx supabase migration up`), poi la applica il deploy.

## Altri comandi

- `./rms prod status`: cosa è acceso, versione in servizio, IP, ultimo backup
- `./rms prod logs` / `logs build` / `logs backup`
- `./rms prod backup`: backup subito
- `./rms prod restore backups/prod/<file>.dump`: riporta il DB a quel momento (chiede conferma, prima fa un backup)
- `./rms prod psql`: console SQL; Studio su http://localhost:55323
- `./rms prod stop`: backup finale, spegne app e DB (i dati restano)

## Se va storto

| Sintomo | Cosa fare |
|---|---|
| I telefoni aprono la pagina ma non vedono dati / "AbortError" | IP del Mac cambiato → `./rms prod deploy` |
| `./rms prod start`: porta 3000 occupata | c'è un altro server (es. sviluppo vecchio): `./rms stop`, poi riprova |
| La comanda non esce | `./rms prod check` (stampante raggiungibile?); popup Ristampa sui telefoni |
| L'app non risponde | `./rms prod restart`; poi `./rms prod logs` |
| Dati rovinati | `./rms prod restore` con l'ultimo backup buono |

Regola di uscita (da decidere prima): es. una comanda persa o server giù per più di 2 minuti → blocchetto cartaceo.
