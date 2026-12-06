# App Android (guscio WebView)

Guida pratica per installare e mantenere l'app Android di Trattoria RMS su telefoni dei
camerieri, tablet e schermi della cucina. Non serve conoscere Android: basta un Mac, un cavo
USB e questi comandi.

## Che cos'è

L'app (pacchetto `it.trattoria.rms`) è un **guscio**: una finestra a schermo intero
(WebView) che apre la webapp servita dal Mac in rete locale (`./rms start`, porta 3000,
HTTP). Tutta la logica resta nella webapp, che **non cambia**: l'app aggiunge solo

- una schermata di **configurazione** (indirizzo del server e pagina iniziale) per ogni
  dispositivo;
- un **gesto nascosto** per tornare alla configurazione;
- in futuro, la modalità **kiosk** per i telefoni dei camerieri (l'app diventa l'unica cosa
  usabile sul dispositivo).

Il codice è in `android/`, gli script in `scripts/android/`.

| Script | A cosa serve |
| --- | --- |
| `scripts/android/build.sh [debug\|release]` | compila l'APK e stampa dove si trova |
| `scripts/android/install.sh [debug\|release] [--serial X]` | compila e installa su tutti i dispositivi collegati (o su uno) |
| `scripts/android/create-keystore.sh` | crea **una sola volta** la chiave di firma release |
| `scripts/android/provision-kiosk.sh --serial X [--dry-run]` | trasforma un dispositivo appena ripristinato in kiosk |

Gli script trovano da soli il JDK 17 e l'SDK Android; `adb` non serve averlo nel PATH
(si trova in `~/Library/Android/sdk/platform-tools/adb`). Negli esempi sotto, per brevità:

```bash
alias adb=~/Library/Android/sdk/platform-tools/adb
```

## Prerequisiti (una volta sola sul Mac)

### JDK 17

Il Java di sistema (8) è troppo vecchio. Si installa Temurin 17 senza toccare il resto:

```bash
mkdir -p ~/Library/Java/JavaVirtualMachines
cd ~/Library/Java/JavaVirtualMachines
curl -L -o jdk17.tar.gz "https://api.adoptium.net/v3/binary/latest/17/ga/mac/aarch64/jdk/hotspot/normal/eclipse"
tar xzf jdk17.tar.gz && rm jdk17.tar.gz
ls   # es. jdk-17.0.21.1+2
```

(Su un Mac Intel sostituisci `aarch64` con `x64`.) Gli script cercano prima
`~/Library/Java/JavaVirtualMachines/jdk-17.0.21.1+2/Contents/Home`, poi qualunque JDK 17
trovato da `/usr/libexec/java_home -v 17`, quindi una versione diversa va bene lo stesso.

### Android SDK (piattaforma 35)

Senza Android Studio, con i soli strumenti da riga di comando
([download "Command line tools only"](https://developer.android.com/studio#command-line-tools-only)):

```bash
mkdir -p ~/Library/Android/sdk/cmdline-tools
cd ~/Library/Android/sdk/cmdline-tools
unzip ~/Downloads/commandlinetools-mac-*_latest.zip && mv cmdline-tools latest
export JAVA_HOME=~/Library/Java/JavaVirtualMachines/jdk-17.0.21.1+2/Contents/Home
~/Library/Android/sdk/cmdline-tools/latest/bin/sdkmanager --licenses
~/Library/Android/sdk/cmdline-tools/latest/bin/sdkmanager "platforms;android-35" "build-tools;35.0.0" "platform-tools"
```

Facoltativo (se apri il progetto con Android Studio, che lo cerca lì):

```bash
echo "sdk.dir=$HOME/Library/Android/sdk" > android/local.properties
```

Il file è ignorato da git. Gli script non ne hanno bisogno: passano `ANDROID_HOME` a Gradle.

### Mac con IP fisso in rete locale

I dispositivi raggiungono il Mac tramite il suo IP (lo stampa `./rms status`, es.
`http://192.168.1.10:3000`). Quell'IP **non deve cambiare**, per due motivi:

1. ogni dispositivo ha l'indirizzo salvato nella propria configurazione;
2. `NEXT_PUBLIC_SUPABASE_URL` in `.env.local` contiene l'IP del Mac (`http://IP_DEL_MAC:54321`)
   ed è **scritto dentro la webapp** da Next.js: all'avvio del server con `./rms start`
   (modalità dev), al momento della build con `npm run serve`. Se l'IP cambia, la pagina si
   apre ma i dati non arrivano: bisogna correggere `.env.local` e riavviare (o ricompilare)
   la webapp.

Soluzione: nel router del ristorante crea una **prenotazione DHCP** (a volte "IP statico",
"Address reservation") che assegna sempre lo stesso IP al Mac (indirizzo MAC della scheda
Wi-Fi o Ethernet: Impostazioni di Sistema → Rete → dettagli → Hardware).

### Firewall del Mac

Se il firewall di macOS è attivo (Impostazioni di Sistema → Rete → Firewall), al primo
`./rms start` compare "Consentire a node di accettare connessioni in entrata?": rispondi
**Consenti**. Se l'hai rifiutato: Firewall → Opzioni → cerca `node` e imposta
"Consenti connessioni in entrata". Vale anche per Docker (Supabase, porta 54321).

Verifica dal telefono: apri Chrome su `http://IP_DEL_MAC:3000`. Se lì non si apre, non si
aprirà neanche nell'app.

## Collegare un dispositivo al Mac

### Opzioni sviluppatore e Debug USB

1. Impostazioni → Info sul telefono → tocca **7 volte "Numero build"** (su Xiaomi "Versione
   MIUI", su Samsung è in Informazioni software). Compare "Ora sei uno sviluppatore".
2. Impostazioni → Sistema → **Opzioni sviluppatore** → attiva **Debug USB**.
3. Collega il cavo USB. Sul telefono compare "Consentire il debug USB?": spunta
   "Consenti sempre da questo computer" e tocca **Consenti**.
4. Controlla dal Mac:

   ```bash
   adb devices
   ```

   Deve comparire `SERIALE    device`. Se c'è scritto `unauthorized`, il popup del punto 3
   non è stato accettato (sblocca lo schermo, ricollega il cavo).

**Xiaomi/Redmi/POCO**: nelle Opzioni sviluppatore attiva anche **"Installa tramite USB"**
(richiede una SIM e l'account Mi solo per questo interruttore) e "Debug USB (impostazioni di
sicurezza)". Senza, l'installazione fallisce con `INSTALL_FAILED_USER_RESTRICTED`.

### Senza cavo (debug wireless)

Telefono e Mac sulla stessa Wi-Fi.

**Android 11 e successivi**: Opzioni sviluppatore → **Debug wireless** → attivalo → "Associa
dispositivo con codice di associazione". Il telefono mostra IP:porta di associazione e un
codice a 6 cifre:

```bash
adb pair 192.168.1.50:37123        # chiede il codice a 6 cifre
adb connect 192.168.1.50:41234     # IP:porta mostrati nella schermata "Debug wireless"
```

**Android 10 e precedenti** (es. OnePlus 5): serve una volta il cavo.

```bash
adb -s SERIALE tcpip 5555
adb connect IP_DEL_TELEFONO:5555   # IP: Impostazioni → Wi-Fi → rete connessa
```

Poi il cavo si può staccare (fino al riavvio del telefono). Con la connessione wireless il
seriale da usare negli script è `IP:porta`.

## Prima installazione

```bash
scripts/android/install.sh                    # versione debug su tutti i dispositivi collegati
scripts/android/install.sh --serial SERIALE   # solo su un dispositivo
```

Per i dispositivi del ristorante usa la **release** (vedi [Firma e aggiornamenti](#firma-e-aggiornamenti)):

```bash
scripts/android/install.sh release
```

Debug e release sono firmate con chiavi diverse: su uno stesso dispositivo scegline una e
resta su quella.

### Schermata di configurazione

Al primo avvio l'app mostra la configurazione:

- **Indirizzo del server**: `http://IP_DEL_MAC:3000` (quello di `./rms status`).
- **Pagina iniziale**, secondo il tipo di dispositivo:

| Dispositivo | Pagina | Note |
| --- | --- | --- |
| Telefono cameriere (Sala) | `/floor-plan` | mappa tavoli, comande |
| Schermo cucina (Cucina) | `/kitchen` | lascialo in carica con "Rimani attivo" (Opzioni sviluppatore) |
| Tablet cassa (Cassa) | `/pos` | conto e pagamenti |

Dopo il salvataggio l'app apre la pagina scelta; il login con PIN è quello della webapp.

### Gesto nascosto di manutenzione

Per tornare alla configurazione (cambiare server o pagina): **tieni premuto per 3 secondi
l'angolo in alto a sinistra** dello schermo. Non c'è nessun pulsante visibile, apposta, così
i clienti e il personale non lo trovano per caso. In modalità kiosk il gesto chiede prima il
PIN admin.

## Firma e aggiornamenti

Android accetta un aggiornamento solo se:

1. è firmato con la **stessa chiave** dell'app installata;
2. ha un **`versionCode` più alto**.

### Chiave release (una volta sola)

```bash
scripts/android/create-keystore.sh
```

Chiede una password (due volte; solo caratteri ASCII, niente accenti né spazi) e crea `android/release.keystore` e
`android/keystore.properties` (entrambi ignorati da git). Rifiuta di sovrascrivere un
keystore esistente.

> **Se perdi `release.keystore` o la sua password, non potrai più aggiornare le app
> installate.** Andrebbero disinstallate una per una (perdendo le impostazioni) e, sui
> dispositivi kiosk, ripristinate di fabbrica. Fai subito un **backup fuori dal repository**
> (chiavetta, password manager, cloud cifrato) del keystore e della password. Per compilare
> da un altro Mac copia lì `release.keystore` e `keystore.properties` in `android/`.

### Pubblicare un aggiornamento

1. In `android/app/build.gradle.kts` aumenta `versionCode` (intero: 1 → 2 → 3…) e
   `versionName` (testo libero, es. `0.2.0`). Lo script release stampa i valori attuali
   come promemoria ma non li modifica.
2. Compila e installa su tutti i dispositivi collegati:

   ```bash
   scripts/android/install.sh release
   ```

   `adb install -r` sostituisce l'app **mantenendo le impostazioni**. Lo script riporta
   per ogni dispositivo "installato" o "FALLITO".

Se cambia solo la webapp non serve aggiornare l'app: basta aggiornare il server sul Mac.

## Kiosk leggero, senza ripristino (blocco app su schermo)

Per un tablet o un telefono che non vuoi resettare. Android tiene l'app in primo piano
finché non la sblocchi; non impedisce di aprire le impostazioni del telefono dopo lo
sblocco, ma basta per la cucina o la cassa.

1. Impostazioni → Sicurezza (o "Sicurezza e privacy" → "Altre impostazioni di sicurezza")
   → **Blocco app su schermo** / "Fissa app" → attivalo, con "Chiedi PIN prima di sbloccare".
2. Apri l'app, apri le app recenti (quadrato o scorri dal basso e fermati), tocca l'icona
   dell'app → **Fissa**.
3. Per sbloccare: tieni premuti insieme **Indietro + Panoramica** (o scorri in su e tieni
   premuto, con navigazione a gesti), poi il PIN del telefono.

## Kiosk completo (Device Owner)

Per i telefoni dei camerieri: l'app diventa **Device Owner**, si avvia da sola e non si
esce senza PIN admin. Richiede un dispositivo **senza account**, quindi appena ripristinato.

> I dettagli di funzionamento della modalità kiosk (cosa viene bloccato, PIN, comandi
> esatti di uscita): **vedi KDoc in `KioskController.kt`**
> (`android/app/src/main/java/it/trattoria/rms/KioskController.kt`), che è la fonte di
> riferimento. Qui sotto la procedura generale.

### 1. Ripristino di fabbrica e configurazione iniziale

1. Impostazioni → Sistema → Ripristino → **Cancella tutti i dati (ripristino dati di
   fabbrica)**.
2. Nella configurazione iniziale: lingua, **Wi-Fi del ristorante**, poi **salta l'account
   Google** ("Salta", "Configura offline", "Non ora"). Non aggiungere neanche account del
   produttore (Samsung, Xiaomi, OnePlus…). Rifiuta i servizi facoltativi.
3. Attiva Opzioni sviluppatore e Debug USB (vedi sopra) e collega il cavo.

### 2. Provisioning con lo script

Prima un controllo senza modifiche:

```bash
scripts/android/provision-kiosk.sh --serial SERIALE --dry-run
```

Verifica che il dispositivo sia collegato e autorizzato, che non ci siano account né altri
utenti. Se ci sono account si ferma e spiega come rimediare. Poi:

```bash
scripts/android/provision-kiosk.sh --serial SERIALE
```

Lo script mostra un avviso e chiede di scrivere **SI**, quindi:

1. compila e installa la release (aggiungi `debug` per la versione debug, solo per prove);
2. esegue `adb shell dpm set-device-owner it.trattoria.rms/.KioskAdminReceiver`;
3. avvia l'app.

Un dispositivo alla volta, sempre con `--serial`.

### 3. Primo avvio in kiosk

- Compare la configurazione: inserisci server e pagina iniziale (di solito `/floor-plan`).
- Al **primo gesto nascosto** (3 s angolo in alto a sinistra) l'app chiede di **impostare il
  PIN admin**; dai gesti successivi in poi lo richiede per entrare in manutenzione.
  Annota il PIN dove annoti la password del keystore.

### Uscire dal kiosk

Gesto nascosto → PIN admin → nella manutenzione l'opzione per uscire dalla modalità kiosk
(dettagli: vedi KDoc in `KioskController.kt`). Serve per usare temporaneamente il telefono,
ad esempio per aprire le impostazioni Wi-Fi.

### Rimuovere il Device Owner

Per restituire il telefono a un uso normale. Un Device Owner non si toglie da `adb` sulle
build di produzione di Android (il comando `dpm remove-active-admin` funziona solo con app
`testOnly`): deve essere l'app stessa a rinunciare (opzione dalla manutenzione, dietro PIN
admin; vedi KDoc in `KioskController.kt`), dopodiché l'app si disinstalla normalmente:

```bash
adb -s SERIALE uninstall it.trattoria.rms
```

Se l'app non risponde o il PIN è perso: **ripristino di fabbrica** (dal menu di recovery:
telefono spento, Volume giù/su + Accensione, varia per modello).

## Problemi comuni

**"Server non raggiungibile" / pagina bianca / errore di connessione nell'app**
1. Sul Mac: `./rms status` → Next.js deve essere acceso.
2. Dal telefono, in Chrome: `http://IP_DEL_MAC:3000`. Se non si apre: stessa Wi-Fi? (non la
   rete ospiti, che spesso isola i dispositivi), firewall del Mac (vedi sopra).
3. L'IP stampato da `./rms status` è uguale a quello nella configurazione dell'app? Se no,
   vedi "IP cambiato".

**La pagina si apre ma non carica tavoli/menu (o resta in caricamento)**
`NEXT_PUBLIC_SUPABASE_URL` in `.env.local` punta a un IP vecchio o a `127.0.0.1`. Mettilo a
`http://IP_DEL_MAC:54321`, poi riavvia la webapp: `./rms restart` (se usi `npm run serve`,
fermalo e rilancialo: rifà la build con il valore nuovo). Ricarica la pagina sui dispositivi.

**IP cambiato**
Imposta la prenotazione DHCP (vedi prerequisiti). Poi correggi `.env.local`, riavvia la
webapp (`./rms restart`) e, su ogni dispositivo, gesto nascosto → nuovo indirizzo del server.

**`unauthorized` in `adb devices`**
Sblocca il telefono e accetta "Consentire il debug USB?". Se il popup non compare: Opzioni
sviluppatore → "Revoca autorizzazioni debug USB", scollega e ricollega il cavo. Se ancora
niente: `adb kill-server` e riprova; prova un altro cavo (alcuni caricano soltanto).

**Nessun dispositivo in `adb devices`**
Cavo solo-ricarica, Debug USB spento, oppure sul telefono la modalità USB è "Solo ricarica":
abbassa la tendina e scegli "Trasferimento file".

**`INSTALL_FAILED_UPDATE_INCOMPATIBLE` (firma diversa)**
L'app installata è firmata con un'altra chiave (debug contro release, o debug di un altro
Mac). Disinstalla e reinstalla:

```bash
adb -s SERIALE uninstall it.trattoria.rms
scripts/android/install.sh release --serial SERIALE
```

Si **perdono le impostazioni** dell'app (server e pagina iniziale): reinseriscile. Su un
dispositivo kiosk la disinstallazione è bloccata: prima togli il Device Owner (vedi sopra).

**`INSTALL_FAILED_VERSION_DOWNGRADE`**
Sul dispositivo c'è un `versionCode` più alto: aumentalo in `android/app/build.gradle.kts`.

**`INSTALL_FAILED_USER_RESTRICTED`** (Xiaomi)
Attiva "Installa tramite USB" nelle Opzioni sviluppatore e accetta il popup sul telefono.

**`dpm set-device-owner` fallisce ("already several accounts", "already provisioned")**
Sul dispositivo c'è un account (anche del produttore) o più utenti: ripristino di fabbrica e
configurazione senza account.

**La build fallisce con "JDK 17 non trovato" o versioni Java**
Installa il JDK 17 come nei prerequisiti. Il Java di sistema (8) non basta.
