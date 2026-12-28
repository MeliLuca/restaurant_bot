# Guida: installare un telefono Android in modalità kiosk

> **Aggiornata al 28/12/2026, app 0.3.11.** Ricavata dall'installazione reale su un Samsung Galaxy XCover7. Basta da sola: si può usare in una chat nuova, anche fuori dal progetto.
> **Non ancora definitiva:** restano problemi aperti (capitolo 7) e collaudo al ristorante da fare. Ogni passo dice se è stato provato.

## 0. Come usarla in una chat nuova

Allega questo file e scrivi:

> Devo installare in kiosk un telefono [MODELLO]. Segui la guida allegata dal capitolo 3, un passo alla volta. Esegui tu i comandi in sola lettura; fermati dove serve la mia mano sul telefono. Registra ogni problema nel capitolo 9.

Regole per l'assistente:

- **Un telefono alla volta**, sempre con `-s SERIALE`. Una sola sessione usa il telefono.
- **Password della chiave, PIN admin e password Wi-Fi li digita solo l'utente.** Non chiederli e non scriverli.
- Gli script `create-keystore.sh` e `provision-kiosk.sh` fanno domande: li lancia l'utente nel terminale.
- Ripristino di fabbrica e "Rimuovi Device Owner" solo dopo conferma esplicita.
- Mai installare in kiosk un APK debug: la prima firma installata è l'unica valida per gli aggiornamenti.
- Prove con ordini e messaggi solo sul server di sviluppo.
- Un comando adb riuscito non prova che l'effetto ci sia: controllare sempre lo stato del telefono.
- **Bug risolto = guida aggiornata, nella stessa sessione.** Dopo la prova sul telefono: spostare il problema da "Aperti" a "Risolti" (capitolo 7) con sintomo, causa, soluzione e versione; correggere il passo di installazione, se cambia; aggiornare la prova nel capitolo 5 e la versione in testata e nel capitolo 8. Se la correzione non è provata, resta tra gli "Aperti".

## 1. Contesto

- **Cosa si installa:** app Android `it.trattoria.rms` ("ePino", fino alla 0.3.7 "Trattoria"), una finestra a schermo intero (WebView) che apre il gestionale del ristorante, servito da un computer sulla stessa rete locale. Senza server raggiungibile l'app non serve a nulla.
- **Kiosk:** l'app diventa *Device Owner* (amministratore del dispositivo) e usa il *lock task* di Android. Il telefono mostra solo l'app; si esce con il PIN admin.
- **Vincolo principale:** Device Owner si imposta via adb solo su un telefono **senza account**. Poi l'app non si disinstalla normalmente.

| Voce | Valore |
| --- | --- |
| Pacchetto / amministratore | `it.trattoria.rms` / `it.trattoria.rms/.KioskAdminReceiver` |
| Progetto sul Mac | `/Users/lucamelissari/order_system` |
| Codice e script Android | `/Users/lucamelissari/order_system/.claude/worktrees/android-shell` (branch `feat/android-shell`, non ancora unito a `dev`) |
| APK | nella cartella sopra: `android/app/build/outputs/apk/release/app-release.apk`. È l'**ultima build fatta**, anche di prova: non installare su telefoni nuovi versioni che finiscono in `-diag` |
| Chiave di firma | nella cartella sopra: `android/release.keystore` e `android/keystore.properties`, esclusi da git |
| Impronta SHA-256 della firma | `ff540655ebc8a8f2ee0ea5f8cf9461b972ffa879db45f1d54ae9fb188198cd88` |
| adb | `~/Library/Android/sdk/platform-tools/adb` |
| Server di sviluppo | porta `3001`, dati sulla porta `54321` |
| Server di produzione | porta `3000`; sarà un altro PC, indirizzo da definire |

> **Attenzione:** la cartella `android-shell` contiene la chiave di firma originale e correzioni non ancora in git. Non cancellarla. Se la chiave si perde, ogni telefono kiosk va ripristinato di fabbrica per ricevere aggiornamenti.

## 2. Una volta sola, sul Mac

- [ ] JDK 17 e Android SDK (piattaforma 35, build-tools 35.0.0, platform-tools).
- [ ] Chiave di firma: **esiste già, non ricrearla.** Tenerne copia fuori dal Mac, con la password.
- [ ] IP fisso per il computer server, con prenotazione DHCP nel router. Se l'IP cambia, tutti i telefoni perdono il server.
- [ ] Se serve compilare, dalla cartella `android-shell`:

```bash
scripts/android/build.sh release
```

## 3. Preparare il telefono

L'ordine conta: a kiosk attivo le Impostazioni sono dietro il PIN admin.

- [ ] **Telefono nuovo o ripristinato** da Impostazioni (non dalla recovery, che può richiedere il vecchio account).
- [ ] **Saltare:** account Google, account Samsung, PIN, impronta, volto, copia da un altro telefono. Niente Area personale o Dual Messenger: possono creare altri utenti, e Device Owner ne ammette uno.
- [ ] **Wi-Fi:** la stessa rete del server, non un hotspot. Salvare già anche la rete del ristorante.
- [ ] **Aggiornamenti di sistema** installati.
- [ ] **Blocco schermo:** "Trascinamento", senza PIN.
- [ ] **Tastiera Samsung:** Gestione generale → Impostazioni tastiera Samsung → testo intuitivo e sostituzione automatica attivi, lingua Italiano. *(Da confermare.)*
- [ ] **Tasti:** nessuna azione su tasto XCover e doppia pressione del laterale; pressione lunga del laterale = menu di spegnimento. *(Da confermare.)*
- [ ] **Auto Blocker spento:** Sicurezza e privacy → Blocco automatico. Può impedire il Debug USB. È una protezione: si riaccende alla consegna.
- [ ] **Debug USB:** Info sul telefono → Informazioni software → 7 tocchi su "Numero build"; poi Opzioni sviluppatore → Debug USB.
- [ ] **Cavo dati** collegato; "Consenti sempre da questo computer" → Consenti.

Controllo:

```bash
~/Library/Android/sdk/platform-tools/adb devices -l
```

Atteso: `SERIALE device`. `unauthorized` = popup non accettato. Elenco vuoto = Debug USB spento o cavo solo ricarica.

## 4. Installare

Dalla cartella `android-shell`. Sostituire `SERIALE`.

**0. Versione.** In `android/app/build.gradle.kts` `versionName` non deve finire in `-diag` (build di prova): in quel caso aspettare la correzione definitiva.

**1. Controllo senza modifiche**

```bash
scripts/android/provision-kiosk.sh --serial SERIALE --dry-run
```

Atteso: `Controlli superati`, cioè 0 account e 1 utente.

**2. Installazione.** La lancia l'utente e scrive `SI`:

```bash
scripts/android/provision-kiosk.sh --serial SERIALE
```

Atteso: `Device Owner attivo`, `Notifiche consentite`, `Batteria senza restrizioni`. Se c'è già l'app kiosk, usare invece "Aggiornare l'app" (capitolo 6).

**3. Sul telefono, subito**

- [ ] Configurazione: indirizzo del server, pagina "Camerieri (telefono)", "Prova connessione", "Salva". I pulsanti Ristorante e Casa contengono indirizzi salvati: controllarli. Tenendoli premuti si salva quello scritto nel campo.
- [ ] Premere 3 secondi nell'angolo in alto a sinistra della pagina, sotto la barra grigia, e **creare il PIN admin** (4–8 cifre). Finché non esiste, lo sceglie il primo che fa il gesto. PIN perso = ripristino di fabbrica.

**4. Verifica dal Mac**

```bash
~/Library/Android/sdk/platform-tools/adb -s SERIALE shell "dumpsys device_policy | grep -A2 'Device Owner:'; dumpsys activity activities | grep mLockTaskModeState; dumpsys package it.trattoria.rms | grep versionName; dumpsys meminfo it.trattoria.rms | grep -E 'Activities:|WebViews:'"
```

Atteso: `it.trattoria.rms`, `mLockTaskModeState=LOCKED`, versione giusta, 1 activity e 1 WebView. Subito dopo un aggiornamento possono risultarne 2 per qualche secondo.

### Senza script

Con il solo file APK release, nell'ordine:

```bash
ADB=~/Library/Android/sdk/platform-tools/adb; S=SERIALE
$ADB -s $S shell dumpsys account | grep "Accounts:"      # atteso: 0
$ADB -s $S shell pm list users                            # atteso: un solo UserInfo
$ADB -s $S install -r app-release.apk
$ADB -s $S shell dpm set-device-owner it.trattoria.rms/.KioskAdminReceiver
$ADB -s $S shell pm grant it.trattoria.rms android.permission.POST_NOTIFICATIONS   # Android 13+
$ADB -s $S shell cmd deviceidle whitelist +it.trattoria.rms
$ADB -s $S shell am start -n it.trattoria.rms/.MainActivity
```

I permessi vanno dati **prima** di aprire l'app: a kiosk attivo le finestre di sistema possono essere bloccate, e l'app le chiede una volta sola.

### Se Device Owner viene rifiutato

1. Cercare account o utenti rimasti, rimuoverli, riprovare.
2. Ripristino di fabbrica, con conferma, e nuovo tentativo.
3. Registrazione con codice QR (mai provata qui).
4. Ripiego debole: "Blocco app su schermo" di Android.

## 5. Collaudare e consegnare

Provare **anche a mano**: i comandi adb non equivalgono sempre al gesto reale.

| Prova | Atteso | XCover7 n. 1 |
| --- | --- | --- |
| Home, Recenti, tendina, scorrimenti dai bordi | Si resta nell'app | Riuscita via adb |
| Tasto XCover, tasto superiore, doppia pressione del laterale | Si resta nell'app | Da fare |
| Tasto di accensione | Schermata di blocco; si apre trascinando in su | Riuscita via adb |
| Riavvio | App riaperta da sola, bloccata | Riuscita |
| Batteria tolta e rimessa | Come sopra | Da fare |
| PIN → "Esci dal kiosk" → Impostazioni → riapertura app | Il blocco torna | Corretta; da rifare con il PIN |
| Aggiornamento dell'app | Blocco, server e PIN conservati | Riuscita |
| Wi-Fi spento e riacceso | Avviso, poi ripresa da sola | Riuscita |
| Batteria nella barra in alto: normale, 20% o meno, 10% o meno, in carica, server non raggiungibile | Percentuale sempre visibile; "Batteria bassa" gialla, "Metti in carica" rossa, fulmine in carica | Riuscita con la 0.3.11 e livelli simulati via adb. Da rifare con scarica vera e cavo staccato |
| Ordine completo; suggerimenti in chat e note | Funziona, campi non coperti dalla tastiera | Da rifare |
| Messaggio chat a schermo spento dopo 1, 5, 10 e 20 minuti | Suono e vibrazione | Riuscita con la 0.3.7 nei log, con cavo collegato e batteria simulata. Da rifare a orecchio e con il cavo staccato |
| Un'ora d'uso e telefono in tasca | Nessun tocco accidentale, batteria accettabile | Da fare |

Consegna:

- [ ] Server di produzione impostato; in alto compare l'indirizzo con `:3000 PROD`.
- [ ] Login e tavoli aperti, senza ordini di prova.
- [ ] PIN → "Esci dal kiosk": spegnere Debug USB, riaccendere Auto Blocker.
- [ ] Riavviare il telefono e controllare che sia bloccato.
- [ ] Compilare il capitolo 8.

## 6. Manutenzione

- **Cambiare server:** 3 secondi in alto a sinistra → PIN → "Impostazioni server". Non serve reinstallare.
- **Passare alla versione desktop o tornare a quella telefono (dalla 0.3.10):** gesto o "Cambia server" → PIN → "Passa alla versione desktop" / "Passa alla versione telefono". Equivale a cambiare "Pagina iniziale" in "Impostazioni server". Nelle pagine del telefono il pulsante non c'è più.
- **Usare il telefono fuori dal kiosk:** gesto → PIN → "Esci dal kiosk". Alla fine riaprire ePino e **riavviare il telefono** (vedi bug aperto sull'arresto anomalo).
- **Aggiornare l'app:** aumentare `versionCode` e `versionName` in `android/app/build.gradle.kts`, riattivare Debug USB, poi dalla cartella `android-shell`:

```bash
scripts/android/install.sh release --serial SERIALE
```

- **Cambia solo il gestionale web:** si aggiorna il server, non i telefoni.
- **Togliere il kiosk per sempre:** gesto → PIN → "Rimuovi Device Owner", poi disinstallare. *(Mai provato.)*

## 7. Problemi noti

### Risolti

Con l'app 0.3.7 o successiva non serve fare nulla, salvo dove indicato.

| Sintomo | Causa | Soluzione |
| --- | --- | --- |
| Il Mac vede il telefono via USB, ma `adb devices` è vuoto | Non accertata; risolto intervenendo sul telefono | Auto Blocker spento, poi Debug USB (capitolo 3) |
| Server non raggiungibile, IP del telefono `172.20.10.x` | Telefono su un'altra rete, tipicamente un hotspot iPhone | Stesso Wi-Fi del server |
| Due copie dell'app aperte | Android tiene l'app HOME in un gruppo separato da quella aperta dall'icona | 0.3.3: resta solo la copia HOME |
| Dopo "Esci dal kiosk" l'app si apre e si chiude, niente blocco | Difetto introdotto nella 0.3.1: avviava la copia HOME prima di chiudere la propria | 0.3.2 |
| Nessun suono o vibrazione in kiosk, anche se il messaggio arriva | Il lock task azzera gli effetti delle notifiche (`mDisableNotificationEffects=true`) | 0.3.4: suona e vibra l'app. Provato entro 40 s dallo spegnimento |
| Il solo tasto di accensione sblocca il telefono | L'app disattivava la schermata di blocco | 0.3.5: si apre trascinando in su |
| Dopo un aggiornamento compare la schermata Home Samsung | L'aggiornamento chiude app e blocco | 0.3.6: l'app si riapre da sola in kiosk |
| Messaggi chat ricevuti fino a circa un minuto dallo spegnimento dello schermo, poi più nulla fino alla riaccensione. Succede anche con il cavo USB | La WebView congela la pagina nascosta dopo 60 s (evento JavaScript `freeze`): timer fermi, nessun heartbeat, il server chiude il WebSocket. La rete e il resto dell'app funzionano | 0.3.7: 2 s dopo lo spegnimento la pagina torna a risultare visibile e non viene congelata. Misurato a 1, 5, 10 e 20 minuti: ricevuto in 1–2 s, con avviso |
| In kiosk non si vede la carica della batteria | La barra di stato di Android è nascosta e disattivata | 0.3.11: percentuale nella barra in alto dell'app, visibile anche con il server non raggiungibile. Avvisi a 20% e 10%, senza suono né vibrazione. Il fulmine compare solo se il telefono carica davvero o è carico al 100% con il cavo collegato |

### Aperti

**Notifiche con il cavo staccato e consumo.** Le prove a schermo spento sono state fatte con il cavo USB collegato e la batteria simulata: in quelle condizioni il processore non si è mai sospeso. L'app lo tiene sveglio per precauzione (wake lock, dalla 0.3.5), ma non è provato se serva davvero né quanta batteria consumi. Dalla 0.3.7 anche la pagina resta attiva tutto il tempo a schermo spento. Da provare: cavo staccato, schermo spento, messaggio dopo 10 minuti; poi il consumo di una notte.

**Arresto anomalo dell'app dopo una manutenzione.** Potrebbe comparire la Home Samsung, rimasta aperta sotto. Non verificato: `am crash` non ha avuto effetto. Precauzione: riavviare dopo ogni "Esci dal kiosk".

**Suggerimenti e correttore della tastiera.** Due cause: i campi nota del gestionale li disattivavano con `autoComplete="off"` (corretto nel web, da riprovare); in chat mancano benché il campo li ammetta, quindi probabile impostazione della tastiera Samsung. Restano spenti di proposito in ricerca e nomi.

**Nuovo nome e nuova icona (0.3.8).** L'app si chiama ePino (il pacchetto resta `it.trattoria.rms`, quindi si aggiorna senza reinstallare). Il Santo con la cloche sostituisce il vecchio logo, anche nella barra di stato. Installato il 28/12/2026 sul telefono n. 1, sopra la 0.3.7: kiosk, Device Owner e server conservati, app riaperta da sola. Da controllare: nome e icona nella schermata Home, icona a tema, simbolo nella barra di stato.

**Icona con il Santo più grande (0.3.9).** Nell'icona 0.3.8 restava troppo vuoto in alto: ora il Santo è più grande e più in alto, anche nell'icona a tema. Cambia solo l'icona. Installato il 28/12/2026 sul telefono n. 1, sopra la 0.3.8: Device Owner conservato, app riaperta da sola e di nuovo bloccata in kiosk (prima dell'aggiornamento il blocco era spento). Da controllare: ritaglio dell'icona nella schermata Home.

**Versione desktop solo dietro il PIN (0.3.10).** Prima un pulsante nelle pagine del telefono apriva la versione desktop a chiunque, mentre la pagina iniziale "Sala (desktop)" non aveva effetto: il gestionale riportava sempre un telefono a `/m/tables`. Ora la scelta è nel menu dopo il PIN e l'app la comunica al gestionale con `?ui=desktop` o `?ui=auto` nell'indirizzo iniziale. Servono sia l'app 0.3.10 sia il gestionale aggiornato. La 0.3.10 non è mai stata installata: la modifica è arrivata sul telefono n. 1 con la 0.3.11, installata il 28/12/2026 sopra la 0.3.9 (app riaperta da sola, blocco, server e accesso conservati); la parte web è provata nel browser. Da provare sul telefono: PIN → versione desktop → riavvio (resta desktop) → PIN → versione telefono.

**Prima installazione con la 0.3.7.** Il telefono n. 1 è partito dalla 0.3.0 ed è stato aggiornato. Sul prossimo controllare con cura il primo avvio.

## 8. Dispositivi installati

Mai scrivere PIN o password.

| Data | Nome | Modello | Seriale | Android / One UI | WebView | App | Note |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 23/12/2026 | XCover7 n. 1 | SM-G556B | R5GL803AYLB | 16 / 8.5, patch 2026-07-05 | 143 | 0.3.11 | Kiosk attivo. Server di produzione `192.168.0.173:3000`. Debug USB ancora acceso |

WebView 108 o superiore: nessun account Google necessario. Se più vecchia, aggiungere l'account solo **dopo** il Device Owner e aggiornarla dal Play Store.

## 9. Registro problemi e correzioni

Una riga per ogni problema nuovo, scritta subito. "Causa" solo se accertata. Quelli del 23/12/2026 sono nel capitolo 7.

| Data | Dispositivo | Passo | Problema (messaggio esatto) | Causa | Correzione | Verificata |
| --- | --- | --- | --- | --- | --- | --- |

## 10. Appendice tecnica

### Regole per il codice kiosk

Valgono per qualunque app Device Owner con WebView; osservate su Android 16.

- Attivare il blocco in `onResume`, non in `onCreate`: un'activity `singleTask` ancora in memoria non ripassa da `onCreate`.
- Applicare ogni restrizione in un proprio `try`: se una fallisce, `startLockTask()` deve partire comunque.
- Aprire la copia HOME con un intent `MAIN` + `HOME` e `setPackage(...)`, **senza** componente esplicito; altrimenti Android non crea un task di tipo HOME. Chiamare `finish()` prima di `startActivity` dal contesto dell'app.
- Gestire `MY_PACKAGE_REPLACED` per rientrare in kiosk dopo un aggiornamento.
- Schermata di blocco nel kiosk: `LOCK_TASK_FEATURE_KEYGUARD` e `setKeyguardDisabled(admin, false)`.
- `DISALLOW_SAFE_BOOT` impedisce di aggirare il kiosk dalla modalità provvisoria; toglierlo prima di rinunciare al Device Owner.
- Una WebView nascosta viene congelata dopo 60 s (visto con WebView 143). Servizio in primo piano, wake lock ed esenzione batteria non lo impediscono. Se la pagina deve ricevere dati a schermo spento, usare una sottoclasse di `WebView` che in `onWindowVisibilityChanged` comunichi di nuovo `VISIBLE` dopo un breve intervallo (qui `LiveWebView.kt`).
- Lasciare comunque alla pagina un passaggio da `hidden`: il gestionale in quel momento salva gli ordini non inviati, e aggiorna i dati quando torna visibile. Due cambi di visibilità consecutivi vengono fusi: separarli di qualche decina di millisecondi.
- Nei campi web, `autoComplete="off"` aggiunge `0x80000` (niente suggerimenti) all'`inputType` Android.

### Diagnosi

Dopo `adb -s SERIALE shell`:

| Cosa | Comando |
| --- | --- |
| Stato del blocco e schermata davanti | `dumpsys activity activities \| grep -E 'mLockTaskModeState\|topResumedActivity'` |
| Eventi dell'app | `logcat -d -v time -s Kiosk:V Notify:V AndroidRuntime:E` |
| Notifiche azzerate dal kiosk | `dumpsys notification \| grep mDisableNotificationEffects` |
| Tipo di tastiera chiesto dal campo | `dumpsys input_method \| grep inputType=` |
| Rete del telefono | `ip -4 addr show wlan0` |

### Trappole nelle prove

- Con il cavo USB il telefono è in carica: per simulare la batteria `dumpsys battery unplug`, poi **sempre** `dumpsys battery reset`.
- Per provare gli avvisi della batteria: `dumpsys battery set ac 0`, `set status 3` (2 = in carica, 4 = collegato ma non carica), `set level 15`. Con la carica simulata Android mostra per qualche istante un proprio riquadro sopra "Cambia server".
- `dumpsys battery unplug` simula solo lo stato della batteria: il cavo continua a tenere sveglio il processore. La sospensione si prova solo a cavo staccato.
- Provare le notifiche a 1, 5 e 10 minuti: dopo pochi secondi funzionano e ingannano. Non accendere lo schermo durante la prova.
- `input text` salta la tastiera: per i suggerimenti toccare i tasti veri.
- `force-stop` e `am crash` sull'app in kiosk non hanno avuto effetto: controllare che il processo sia davvero cambiato.
- Provare la riapertura dopo una vera uscita con PIN, non solo con l'app già bloccata.
