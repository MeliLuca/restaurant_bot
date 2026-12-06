#!/usr/bin/env bash
# Compila l'APK.
# Uso: scripts/android/build.sh [debug|release]   (predefinito: debug)
set -euo pipefail
source "$(cd "$(dirname "$0")" && pwd)/_common.sh"

TYPE="$(parse_build_type "${1:-debug}")"

[ -x "$ANDROID_DIR/gradlew" ] || die "gradlew non trovato in $ANDROID_DIR"

if [ "$TYPE" = "release" ]; then
  if [ ! -f "$ANDROID_DIR/keystore.properties" ]; then
    die "Manca android/keystore.properties: senza chiave non si firma la release.
Creala una volta sola con: scripts/android/create-keystore.sh
(Se la chiave esiste già su un altro Mac, copia da lì il keystore e keystore.properties nella cartella android/.)"
  fi
  echo
  info "Versione attuale: $(print_version)"
  warn "Per aggiornare app già installate, versionCode deve essere PIÙ ALTO di quello installato."
  echo "    Se questa build va distribuita, aumenta versionCode (e versionName) in android/app/build.gradle.kts prima di continuare."
  echo
fi

detect_java
detect_sdk

if [ "$TYPE" = "release" ]; then GRADLE_TASK="assembleRelease"; else GRADLE_TASK="assembleDebug"; fi

info "Compilo ($TYPE) con JDK in $JAVA_HOME"
(cd "$ANDROID_DIR" && ./gradlew --console=plain "$GRADLE_TASK")

APK="$(apk_path "$TYPE")"
[ -f "$APK" ] || die "Compilazione terminata ma APK non trovato in $APK"
echo
ok "APK pronto: $APK"
