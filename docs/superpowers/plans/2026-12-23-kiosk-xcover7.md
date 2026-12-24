# Installazione kiosk su Samsung Galaxy XCover7 — piano

> **Per le sessioni che eseguono il piano:** usare superpowers:executing-plans, un compito alla volta, spuntando le caselle. Un solo telefono: mai due sessioni insieme sul dispositivo. Ogni problema va scritto subito nel registro di `docs/kiosk-installazione.md`, non a fine lavoro.

**Obiettivo:** XCover7 bloccato sull'app Trattoria (Device Owner), pronto per il servizio, più una procedura collaudata da ripetere sui prossimi telefoni.

**Approccio:** si usa l'app esistente `it.trattoria.rms` (guscio WebView) e lo script `scripts/android/provision-kiosk.sh`. Prima si preparano chiave di firma, codice e APK sul Mac; poi si configura il telefono; infine si collauda.

**Riferimenti:** `docs/android.md`, `scripts/android/` e `android/`, oggi solo sul branch `feat/android-shell` (worktree `.claude/worktrees/android-shell`).

## Situazione al 23/12/2026

- App 0.2.1 (`versionCode` 3), provata solo sul OnePlus 5 e **senza** Device Owner. Il blocco kiosk completo non è mai stato provato su un telefono vero: l'XCover7 è il primo.
- **Manca la chiave di firma release.** Esiste solo l'APK debug.
- `dev` non contiene `android/`. Il merge di `feat/android-shell` ha un solo conflitto: `.gitignore`.
- IP del Mac: oggi, a casa, `192.168.0.173`. I pulsanti dell'app propongono Casa `192.168.0.145` (vecchio) e Ristorante `192.168.1.167`.
- Produzione spenta. XCover7 non ancora collegato al Mac.
- **Aggiornamento:** installazione e prove ora a casa, sul Mac di sviluppo (`192.168.0.173:3001`). Il PC di produzione sarà un altro: quando c'è, prenotare il suo IP nel router del ristorante (non quello del Mac), cambiare server sul telefono dal PIN admin e copiare lì la chiave di firma solo se dovrà compilare l'app.
- Codice del compito 2 scritto e compilato in debug nel worktree, senza commit. Compito 1 (merge) rimandato: non serve per installare.

## Regole

- Mai usare l'APK debug per il kiosk: la prima chiave installata resta l'unica valida per gli aggiornamenti.
- Il telefono non deve avere account (Google o Samsung), blocco schermo, Area personale o Dual Messenger prima del provisioning.
- Password della chiave, password Wi-Fi e PIN admin li digita solo Luca. Non si scrivono nei documenti.
- Prove con ordini solo sul server di sviluppo `:3001`. Su `:3000` (produzione) si apre l'app senza inviare ordini di prova.
- Ripristino di fabbrica solo dopo conferma esplicita di Luca.

## Calendario

| Sessione | Compiti | Dove | Serve |
| --- | --- | --- | --- |
| A — Preparazione | 1, 2, 3 | Mac | Luca per la password della chiave |
| B — Installazione | 4, 5 | casa | XCover7, cavo USB dati |
| C — Collaudo | 6, 7 | casa, poi ristorante | Wi-Fi e router del ristorante |
| D — Documento finale | 8 | Mac | registro problemi compilato |

L'ordine è obbligatorio. Le sessioni B e C non vanno fatte durante il servizio.

---

## Sessione A — Preparazione

### Compito 1: portare l'app Android in `dev`

- [ ] **Claude:** merge di `feat/android-shell` in `dev`, tenendo in `.gitignore` le righe di entrambi i lati.
- [ ] **Claude:** verificare che `git check-ignore android/keystore.properties android/release.keystore android/local.properties` stampi tutti e tre i percorsi.
- [ ] **Claude:** `scripts/android/build.sh debug` dalla cartella principale. Atteso: `APK pronto`.

### Compito 2: correggere il kiosk prima dell'installazione

**File:** `KioskController.kt`, `MainActivity.kt`, `ServerPreset` in `Prefs.kt`, `app/build.gradle.kts`, `scripts/android/provision-kiosk.sh`.

Problemi trovati leggendo il codice, da confermare sul telefono:

| Problema | Correzione |
| --- | --- |
| Il blocco parte solo in `MainActivity.onCreate`. Dopo "Esci dal kiosk", riaprendo l'app ancora in memoria il telefono può restare sbloccato. | Chiamare `KioskController.onAppStart(this)` all'inizio di `onResume`, non più in `onCreate`. `exitKiosk` imposta `KioskController.maintenance = true`, che fa saltare `onAppStart`; `MainActivity.onStop` lo riporta a `false`. |
| In `onAppStart` un solo `try` copre tutto: se una restrizione fallisce su Samsung, il blocco non parte. | Ogni restrizione nel proprio `step(...)`; `startLockTask()` viene tentato sempre. |
| La modalità provvisoria può aggirare il kiosk. | `addUserRestriction(admin, UserManager.DISALLOW_SAFE_BOOT)`; toglierla in `releaseDeviceOwner` prima di `clearDeviceOwnerApp`. |
| Le richieste "notifiche" e "batteria" compaiono una volta sola, a kiosk già attivo, dove possono essere bloccate. | Lo script le concede via adb prima di avviare l'app (sotto). |
| Indirizzo "Casa" vecchio. | Predefinito `http://192.168.0.173:3000`. Sul telefono resta modificabile. |

- [ ] **Claude:** applicare le correzioni; `versionCode = 4`, `versionName = "0.3.0"`.
- [ ] **Claude:** in `provision-kiosk.sh`, dopo il Device Owner e prima di `am start`:

```bash
A shell pm grant "$APP_ID" android.permission.POST_NOTIFICATIONS   # solo se SDK_INT >= 33
A shell cmd deviceidle whitelist "+$APP_ID"
```

  Ogni comando va verificato e, se fallisce, produce un avviso senza fermare lo script. Controlli: `dumpsys package it.trattoria.rms` contiene `POST_NOTIFICATIONS: granted=true`; `cmd deviceidle whitelist` elenca `it.trattoria.rms`.
- [ ] **Claude:** `bash -n scripts/android/provision-kiosk.sh` e build debug senza errori; commit.

### Compito 3: chiave di firma e APK release

- [ ] **Luca,** nel terminale: `scripts/android/create-keystore.sh`. Lo script chiede la password.
- [ ] **Luca:** copiare `android/release.keystore` e la password fuori dal Mac (password manager o chiavetta). Senza questa copia non si prosegue: chiave persa significa ripristino di fabbrica di ogni telefono kiosk.
- [ ] **Claude:** `scripts/android/build.sh release`, poi `apksigner verify --print-certs` sull'APK. Atteso: certificato `CN=Trattoria RMS`. Annotare l'impronta SHA-256 nella procedura.

---

## Sessione B — Installazione

### Compito 4: preparare il telefono

- [ ] **Luca:** se il telefono è già stato configurato con un account, fermarsi e dirlo: serve un ripristino da Impostazioni (non dalla recovery, che può chiedere il vecchio account).
- [ ] **Luca:** configurazione iniziale con Wi-Fi di casa. Saltare account Google, account Samsung, blocco schermo, impronta, volto e copia dati da un altro telefono.
- [ ] **Luca:** installare gli aggiornamenti di sistema finché non ce ne sono più.
- [ ] **Luca:** Impostazioni → Wi-Fi → Aggiungi rete: salvare già anche la rete del ristorante.
- [ ] **Luca:** nelle impostazioni dei tasti, togliere l'azione dalla doppia pressione del tasto laterale e dal tasto XCover; assegnare alla pressione lunga del laterale il menu di spegnimento.
- [ ] **Luca:** Sicurezza e privacy → **Blocco automatico (Auto Blocker)**: disattivarlo. Finché è spento manca una protezione contro comandi e app non autorizzati via USB; si riaccende al compito 7.
- [ ] **Luca:** Informazioni software → 7 tocchi su "Numero build"; Opzioni sviluppatore → **Debug USB**; collegare il cavo e scegliere "Consenti sempre da questo computer".
- [ ] **Claude:** `adb devices -l`. Atteso: l'XCover7 in stato `device`. Annotare modello, Android, One UI, patch e versione WebView.
- [ ] **Claude:** WebView 108 o superiore: nessun account Google necessario. Se inferiore: aggiungere l'account solo dopo il compito 5.

### Compito 5: provisioning (punto di decisione)

- [ ] **Claude:** `scripts/android/provision-kiosk.sh --serial SERIALE --dry-run`. Atteso: `Controlli superati`.
- [ ] **Luca,** nel terminale: `scripts/android/provision-kiosk.sh --serial SERIALE`, poi scrivere `SI`. Atteso: `Device Owner attivo`.
- [ ] **Claude:** `adb shell dumpsys device_policy | grep -A3 "Device Owner"`. Atteso: `it.trattoria.rms`.
- [ ] **Luca,** subito: gesto di 3 s nell'angolo in alto a sinistra → creare il PIN admin e conservarlo con la password della chiave. Finché non esiste, può sceglierlo chiunque.
- [ ] **Luca:** server di sviluppo `192.168.0.173:3001`, pagina "Camerieri (telefono)", "Prova connessione", salva.

**Se Device Owner viene rifiutato:** annotare l'errore esatto, poi nell'ordine: (1) togliere account o utenti rimasti e riprovare; (2) ripristino di fabbrica, con conferma, e nuovo tentativo; (3) registrazione con codice QR, che richiede un piano a parte; (4) provvisoriamente, "Blocco app su schermo" di Android, che è più debole.

---

## Sessione C — Collaudo

### Compito 6: prove a casa, sul server di sviluppo

| # | Prova | Risultato atteso |
| --- | --- | --- |
| 1 | Home, Recenti, tendina, gesti dai bordi | Si resta nell'app |
| 2 | Tasto XCover, tasto superiore, doppia pressione del laterale | Si resta nell'app |
| 3 | Riavvio, poi spegnimento con batteria tolta e rimessa | L'app riparte da sola, bloccata |
| 4 | Avvio in modalità provvisoria | Non disponibile |
| 5 | 5 PIN sbagliati | Blocco di 60 s |
| 6 | "Esci dal kiosk", uso delle Impostazioni, riapertura dell'app | Il blocco si riattiva |
| 7 | Barra in alto, angolo nascosto, tastiera, schermata PIN | Niente coperto da fotocamera o barre |
| 8 | Login, tavolo, ordine di prova, rivedi, invia | Funziona come sul OnePlus |
| 9 | Wi-Fi spento e riacceso dal router; server fermato e riavviato | Pagina offline, poi ripresa automatica |
| 10 | Messaggio chat a schermo spento, dopo 1 e 10 minuti | Suono e vibrazione; oltre 4 minuti è un limite noto, annotare l'esito |
| 11 | Un'ora d'uso e telefono in tasca | Annotare consumo batteria e tocchi accidentali: l'app tiene lo schermo acceso e il blocco schermo è disattivato |
| 12 | `install.sh release --serial SERIALE` sull'app già in kiosk | Impostazioni e PIN conservati, blocco ancora attivo |

- [ ] **Claude e Luca:** eseguire tutte le prove. Ogni errore: registro, correzione, `versionCode` + 1, nuova prova. Non provare "Rimuovi Device Owner" qui: annullerebbe l'installazione.

### Compito 7: ristorante e consegna

- [ ] **Luca:** nel router del ristorante, prenotazione DHCP per il Mac su `192.168.1.167`. Senza, un cambio di IP scollega tutti i telefoni.
- [ ] **Luca:** `./rms prod start`; sul telefono, PIN admin → "Impostazioni server" → Ristorante → "Prova connessione" → salva. In alto deve comparire `192.168.1.167:3000 PROD`.
- [ ] **Luca:** login e apertura tavoli, senza inviare ordini di prova. Controllare il Wi-Fi in sala, cucina e punti esterni.
- [ ] **Luca:** ultima manutenzione: spegnere Debug USB, riaccendere Auto Blocker, riaprire l'app e verificare il blocco. Per aggiornare l'APK in futuro si inverte questo passo.
- [ ] **Luca:** un servizio reale con il OnePlus pronto come riserva.

---

## Sessione D — Documento finale

### Compito 8: rendere la procedura riutilizzabile

- [ ] **Claude:** in `docs/kiosk-installazione.md` sostituire ogni voce "da verificare" con ciò che è successo davvero e riportare le correzioni del registro nei passi.
- [ ] **Claude:** aggiornare `docs/android.md`, che ripete la vecchia procedura kiosk: rimandare al nuovo documento.
- [ ] **Claude:** commit su `dev`.
- [ ] **Verifica:** il secondo telefono si installa seguendo solo il documento. Ogni punto in cui serve chiedere aiuto è una correzione da fare.
