#!/usr/bin/env bash
# Configura un dispositivo appena ripristinato come kiosk (Device Owner).
# Uso: scripts/android/provision-kiosk.sh --serial SERIALE [release|debug] [--dry-run]
#   --dry-run  esegue solo i controlli preliminari, senza installare né modificare nulla.
# Dettagli della modalità kiosk: vedi KDoc in android/app/src/main/java/it/trattoria/rms/KioskController.kt
set -euo pipefail
source "$(cd "$(dirname "$0")" && pwd)/_common.sh"

TYPE="release"
SERIAL=""
DRY_RUN=0
while [ $# -gt 0 ]; do
  case "$1" in
    debug|release) TYPE="$1" ;;
    --serial) [ $# -ge 2 ] || die "--serial richiede un valore"; SERIAL="$2"; shift ;;
    --serial=*) SERIAL="${1#--serial=}" ;;
    --dry-run) DRY_RUN=1 ;;
    -h|--help) echo "Uso: $0 --serial SERIALE [release|debug] [--dry-run]"; exit 0 ;;
    *) die "Argomento sconosciuto: $1 (uso: $0 --serial SERIALE [release|debug] [--dry-run])" ;;
  esac
  shift
done
[ -n "$SERIAL" ] || die "Serve --serial SERIALE (lo vedi con: ~/Library/Android/sdk/platform-tools/adb devices). Un dispositivo alla volta."

RECEIVER="$APP_ID/.KioskAdminReceiver"
detect_sdk
A() { "$ADB" -s "$SERIAL" "$@"; }

# ---------- Controlli preliminari ----------
info "Controlli preliminari su $SERIAL"
STATE="$(adb_state_of "$SERIAL")"
if [ "$STATE" != "device" ]; then
  echo "${C_RED}ERRORE:${C_OFF} il dispositivo '$SERIAL' non è pronto." >&2
  explain_state "$STATE" >&2
  exit 1
fi
MODEL="$(A shell getprop ro.product.model | tr -d '\r')"
SDK_INT="$(A shell getprop ro.build.version.sdk | tr -d '\r')"
ok "Collegato: $MODEL (API $SDK_INT)"

DP="$(A shell dumpsys device_policy 2>/dev/null | tr -d '\r' || true)"
if case "$DP" in *"$APP_ID"*) true ;; *) false ;; esac; then
  OWNER_ALREADY=1
  warn "L'app risulta già amministratore/Device Owner su questo dispositivo."
else
  OWNER_ALREADY=0
fi

ACCOUNTS="$(A shell dumpsys account 2>/dev/null | tr -d '\r' | sed -n 's/^[[:space:]]*Accounts:[[:space:]]*\([0-9][0-9]*\).*/\1/p' | head -1)"
if [ -z "$ACCOUNTS" ]; then
  die "Non riesco a leggere gli account del dispositivo (dumpsys account). Interrompo per sicurezza."
fi
if [ "$ACCOUNTS" != "0" ] && [ "$OWNER_ALREADY" = 0 ]; then
  echo "${C_RED}ERRORE:${C_OFF} sul dispositivo ci sono $ACCOUNTS account:" >&2
  A shell dumpsys account 2>/dev/null | tr -d '\r' | grep 'Account {' | sed 's/^[[:space:]]*/    /' >&2 || true
  cat >&2 <<MSG

Android permette di diventare Device Owner SOLO su un dispositivo senza account.
Cosa fare:
  1. Ripristino di fabbrica (Impostazioni → Sistema → Ripristino → Cancella tutti i dati).
  2. Nella configurazione iniziale collega il Wi-Fi del ristorante ma SALTA
     l'accesso a Google (\"Salta\" / \"Configura offline\") e non aggiungere altri account
     (niente Samsung, Xiaomi, OnePlus account).
  3. Attiva di nuovo Opzioni sviluppatore + Debug USB e rilancia questo script.
MSG
  exit 1
fi
ok "Nessun account sul dispositivo"

USERS="$(A shell pm list users 2>/dev/null | tr -d '\r' | grep -c 'UserInfo{' || true)"
if [ "${USERS:-1}" -gt 1 ]; then
  die "Sul dispositivo ci sono $USERS utenti (o un profilo di lavoro/ospite). Device Owner richiede un solo utente: rimuovili o fai un ripristino di fabbrica."
fi
ok "Un solo utente"

if [ "$DRY_RUN" = 1 ]; then
  echo
  ok "Controlli superati (--dry-run: nessuna modifica fatta)."
  exit 0
fi

# ---------- Conferma ----------
cat <<MSG

${C_RED}################################################################################
#                                                                              #
#   STAI PER TRASFORMARE QUESTO DISPOSITIVO IN UN TERMINALE KIOSK              #
#                                                                              #
#   Dispositivo: $(printf '%-62s' "$SERIAL  $MODEL")#
#                                                                              #
#   - L'app Trattoria diventa Device Owner: controlla il dispositivo.          #
#   - Il telefono si avvierà sempre sull'app; l'uscita richiede il PIN admin   #
#     (impostato al primo gesto nascosto, 3 s nell'angolo in alto a sinistra). #
#   - L'app NON si può disinstallare normalmente. Per tornare indietro serve   #
#     rimuovere il Device Owner (vedi docs/android.md) o un ripristino di      #
#     fabbrica.                                                                #
#   - Gli aggiornamenti futuri vanno firmati con la STESSA chiave release.     #
#                                                                              #
################################################################################${C_OFF}

MSG
read -r -p "Per continuare scrivi SI (in maiuscolo): " ANSWER
[ "$ANSWER" = "SI" ] || die "Annullato, nessuna modifica fatta."

# ---------- Installazione ----------
"$SCRIPT_DIR/build.sh" "$TYPE"
APK="$(apk_path "$TYPE")"
info "Installo $APK"
OUT="$(A install -r "$APK" 2>&1 || true)"
echo "$OUT" | sed 's/^/    /'
has_line "$OUT" '^Success' || die "Installazione fallita (vedi messaggio sopra e la sezione Problemi in docs/android.md)."

# ---------- Device Owner ----------
if [ "$OWNER_ALREADY" = 1 ]; then
  info "Device Owner già impostato, salto dpm set-device-owner."
else
  info "Imposto Device Owner: dpm set-device-owner $RECEIVER"
  OUT="$(A shell dpm set-device-owner "$RECEIVER" 2>&1 | tr -d '\r' || true)"
  echo "$OUT" | sed 's/^/    /'
  if ! has_line "$OUT" '[Ss]uccess'; then
    die "dpm set-device-owner non è riuscito.
Cause tipiche: account presenti (anche di sistema del produttore), più utenti,
un altro Device Owner già impostato. Soluzione sicura: ripristino di fabbrica senza account."
  fi
fi
ok "Device Owner attivo"

# ---------- Avvio ----------
info "Avvio l'app"
A shell am start -n "$APP_ID/.MainActivity" >/dev/null
echo
ok "Fatto. Sul dispositivo si apre la schermata di configurazione:"
echo "    inserisci indirizzo del server (es. http://192.168.1.10:3000) e pagina iniziale."
echo "    Il primo gesto nascosto (3 s angolo in alto a sinistra) chiede di impostare il PIN admin."
echo "    Dettagli: vedi KDoc in KioskController.kt e docs/android.md."
echo
info "Aggiornamenti della WebView"
echo "    Il Device Owner è impostato: SOLO ORA puoi aggiungere un account Google"
echo "    (Impostazioni → Account), così il Play Store aggiorna Android System WebView."
echo "    Senza account la WebView resta vecchia e alcune schermate non funzionano bene."
echo "    Procedura: docs/android.md → Kiosk completo → 4. Account Google dopo il provisioning."
