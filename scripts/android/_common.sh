#!/usr/bin/env bash
# Funzioni comuni per gli script Android (incluso con "source", non eseguirlo da solo).
# Compatibile con bash 3.2 (macOS).

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
# RMS_ANDROID_DIR permette di puntare a una copia del progetto (utile per le prove).
ANDROID_DIR="${RMS_ANDROID_DIR:-$REPO_ROOT/android}"
APP_ID="it.trattoria.rms"

if [ -t 1 ]; then
  C_RED=$'\033[1;31m'; C_YEL=$'\033[1;33m'; C_GRN=$'\033[1;32m'; C_BLD=$'\033[1m'; C_OFF=$'\033[0m'
else
  C_RED=""; C_YEL=""; C_GRN=""; C_BLD=""; C_OFF=""
fi

info() { echo "${C_BLD}==>${C_OFF} $*"; }
ok()   { echo "${C_GRN}OK${C_OFF}  $*"; }
warn() { echo "${C_YEL}ATTENZIONE:${C_OFF} $*" >&2; }
die()  { echo "${C_RED}ERRORE:${C_OFF} $*" >&2; exit 1; }

# JDK 17: prima il Temurin installato a mano, poi java_home -v 17, poi JAVA_HOME già impostato.
detect_java() {
  local temurin="$HOME/Library/Java/JavaVirtualMachines/jdk-17.0.21.1+2/Contents/Home"
  local found=""
  if [ -x "$temurin/bin/java" ]; then
    found="$temurin"
  elif found="$(/usr/libexec/java_home -v 17 2>/dev/null)" && [ -n "$found" ] && [ -x "$found/bin/java" ]; then
    :
  elif [ -n "${JAVA_HOME:-}" ] && [ -x "$JAVA_HOME/bin/java" ]; then
    found="$JAVA_HOME"
  else
    die "JDK 17 non trovato. Installalo (vedi docs/android.md, sezione Prerequisiti)."
  fi
  export JAVA_HOME="$found"
  export PATH="$JAVA_HOME/bin:$PATH"
}

# Android SDK: ANDROID_HOME se valido, altrimenti ~/Library/Android/sdk.
detect_sdk() {
  if [ -z "${ANDROID_HOME:-}" ] || [ ! -d "${ANDROID_HOME:-}" ]; then
    export ANDROID_HOME="$HOME/Library/Android/sdk"
  fi
  [ -d "$ANDROID_HOME" ] || die "Android SDK non trovato in $ANDROID_HOME (vedi docs/android.md, sezione Prerequisiti)."
  export ANDROID_SDK_ROOT="$ANDROID_HOME"
  ADB="$ANDROID_HOME/platform-tools/adb"
  [ -x "$ADB" ] || die "adb non trovato in $ADB. Installa: sdkmanager \"platform-tools\""
}

# Normalizza il tipo di build (debug|release).
parse_build_type() {
  case "${1:-debug}" in
    debug|release) echo "${1:-debug}" ;;
    *) die "Tipo di build sconosciuto: '$1' (usa debug oppure release)" ;;
  esac
}

apk_path() {
  echo "$ANDROID_DIR/app/build/outputs/apk/$1/app-$1.apk"
}

# Versione letta da app/build.gradle.kts (solo lettura).
print_version() {
  local gradle="$ANDROID_DIR/app/build.gradle.kts" code name
  code="$(sed -n 's/^[[:space:]]*versionCode[[:space:]]*=[[:space:]]*\([0-9][0-9]*\).*/\1/p' "$gradle" | head -1)"
  name="$(sed -n 's/^[[:space:]]*versionName[[:space:]]*=[[:space:]]*"\([^"]*\)".*/\1/p' "$gradle" | head -1)"
  echo "versionCode = ${code:-?}   versionName = ${name:-?}   (android/app/build.gradle.kts)"
}

# Vero se il testo $1 contiene una riga che corrisponde alla regex $2.
# (Niente "echo | grep -q": con pipefail il SIGPIPE darebbe falsi negativi.)
has_line() {
  printf '%s\n' "$1" | grep -E "$2" >/dev/null
}

# Elenco dei seriali adb in stato "device" (uno per riga).
adb_ready_serials() {
  "$ADB" devices | awk 'NR>1 && $2=="device" {print $1}'
}

# Stato adb di un seriale ("device", "unauthorized", "offline"...) o vuoto se assente.
adb_state_of() {
  "$ADB" devices | awk -v s="$1" 'NR>1 && $1==s {print $2}'
}

explain_state() {
  case "$1" in
    unauthorized) echo "  Sul telefono compare \"Consentire il debug USB?\": tocca Consenti (spunta \"Consenti sempre da questo computer\")." ;;
    offline)      echo "  Il dispositivo è offline: scollega e ricollega il cavo, oppure esegui: $ADB kill-server" ;;
    "")           echo "  Dispositivo non trovato. Controlla cavo, Debug USB e l'elenco: $ADB devices" ;;
    *)            echo "  Stato adb: $1" ;;
  esac
}
