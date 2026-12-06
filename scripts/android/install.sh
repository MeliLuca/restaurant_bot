#!/usr/bin/env bash
# Compila e installa l'APK su tutti i dispositivi collegati (o su uno solo).
# Uso: scripts/android/install.sh [debug|release] [--serial SERIALE]
set -euo pipefail
source "$(cd "$(dirname "$0")" && pwd)/_common.sh"

TYPE="debug"
SERIAL=""
while [ $# -gt 0 ]; do
  case "$1" in
    debug|release) TYPE="$1" ;;
    --serial) [ $# -ge 2 ] || die "--serial richiede un valore"; SERIAL="$2"; shift ;;
    --serial=*) SERIAL="${1#--serial=}" ;;
    -h|--help) echo "Uso: $0 [debug|release] [--serial SERIALE]"; exit 0 ;;
    *) die "Argomento sconosciuto: $1 (uso: $0 [debug|release] [--serial SERIALE])" ;;
  esac
  shift
done

detect_sdk

# Prima i dispositivi, così non si compila per niente.
TARGETS=""
if [ -n "$SERIAL" ]; then
  STATE="$(adb_state_of "$SERIAL")"
  if [ "$STATE" != "device" ]; then
    echo "${C_RED}ERRORE:${C_OFF} il dispositivo '$SERIAL' non è pronto." >&2
    explain_state "$STATE" >&2
    exit 1
  fi
  TARGETS="$SERIAL"
else
  TARGETS="$(adb_ready_serials)"
  OTHERS="$("$ADB" devices | awk 'NR>1 && NF>=2 && $2!="device" {print "  " $1 " (" $2 ")"}')"
  if [ -n "$OTHERS" ]; then
    warn "Questi dispositivi sono collegati ma non pronti e verranno saltati:"
    echo "$OTHERS" >&2
    echo "  (unauthorized = accetta il popup \"Consentire il debug USB?\" sul telefono)" >&2
  fi
  [ -n "$TARGETS" ] || die "Nessun dispositivo pronto. Collega un telefono con il Debug USB attivo (vedi docs/android.md)."
fi

"$SCRIPT_DIR/build.sh" "$TYPE"
APK="$(apk_path "$TYPE")"

echo
info "Installo $APK"
OK_LIST=""; FAIL_LIST=""; INCOMPATIBLE=0
for s in $TARGETS; do
  MODEL="$("$ADB" -s "$s" shell getprop ro.product.model 2>/dev/null | tr -d '\r' || true)"
  echo "--- $s ${MODEL:+($MODEL)}"
  OUT="$("$ADB" -s "$s" install -r "$APK" 2>&1 || true)"
  echo "$OUT" | sed 's/^/    /'
  if echo "$OUT" | grep -q '^Success'; then
    OK_LIST="$OK_LIST $s"
  else
    FAIL_LIST="$FAIL_LIST $s"
    if echo "$OUT" | grep -q 'INSTALL_FAILED_UPDATE_INCOMPATIBLE'; then INCOMPATIBLE=1; fi
    if echo "$OUT" | grep -q 'INSTALL_FAILED_VERSION_DOWNGRADE'; then
      echo "    -> sul dispositivo c'è una versione più nuova: aumenta versionCode in android/app/build.gradle.kts."
    fi
    if echo "$OUT" | grep -q 'INSTALL_FAILED_USER_RESTRICTED'; then
      echo "    -> Xiaomi/MIUI: attiva \"Installa tramite USB\" nelle Opzioni sviluppatore e accetta il popup sul telefono."
    fi
  fi
done

echo
echo "${C_BLD}Riepilogo${C_OFF}"
for s in $OK_LIST;   do echo "  ${C_GRN}installato${C_OFF}  $s"; done
for s in $FAIL_LIST; do echo "  ${C_RED}FALLITO${C_OFF}     $s"; done

if [ "$INCOMPATIBLE" = 1 ]; then
  cat <<MSG

${C_YEL}INSTALL_FAILED_UPDATE_INCOMPATIBLE = firma diversa.${C_OFF}
L'app installata è firmata con un'altra chiave (es. debug da un altro Mac, o release
contro debug). Android non permette di aggiornarla. Soluzione: disinstallarla e reinstallare.
  $ADB -s SERIALE uninstall $APP_ID
ATTENZIONE: si perdono le impostazioni dell'app (indirizzo server, pagina iniziale):
andranno reinserite nella schermata di configurazione.
Su un dispositivo in kiosk (Device Owner) la disinstallazione è bloccata: vedi docs/android.md.
MSG
fi

[ -z "$FAIL_LIST" ] || exit 1
