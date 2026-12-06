#!/usr/bin/env bash
# Crea la chiave di firma release: android/release.keystore + android/keystore.properties.
# Uso: scripts/android/create-keystore.sh
# Da eseguire UNA SOLA VOLTA per tutta la vita dell'app.
set -euo pipefail
source "$(cd "$(dirname "$0")" && pwd)/_common.sh"

KEYSTORE="$ANDROID_DIR/release.keystore"
PROPS="$ANDROID_DIR/keystore.properties"
ALIAS="trattoria"

[ -d "$ANDROID_DIR" ] || die "Cartella del progetto Android non trovata: $ANDROID_DIR"
if [ -e "$KEYSTORE" ]; then
  die "Esiste già $KEYSTORE: non lo sovrascrivo.
Se lo sostituisci, le app già installate NON si potranno più aggiornare.
Se vuoi davvero ricominciare da zero, spostalo a mano altrove (non cancellarlo)."
fi
if [ -e "$PROPS" ]; then
  die "Esiste già $PROPS ma manca il keystore.
Probabilmente il keystore è stato spostato o perso: recuperalo dal backup e rimettilo in $KEYSTORE.
Se sei sicuro di voler creare una chiave nuova, cancella prima $PROPS."
fi

detect_java
command -v keytool >/dev/null 2>&1 || die "keytool non trovato in $JAVA_HOME/bin"

cat <<MSG

${C_RED}################################################################################
#                                                                              #
#   ATTENZIONE: STAI CREANDO LA CHIAVE DI FIRMA DELL'APP.                      #
#                                                                              #
#   Se perdi questo file (o la sua password) NON potrai MAI PIÙ aggiornare     #
#   l'app sui dispositivi su cui è già installata: andrebbe disinstallata      #
#   su ognuno (perdendo le impostazioni) e reinstallata con la chiave nuova.   #
#   Sui telefoni in modalità kiosk significa un ripristino di fabbrica.        #
#                                                                              #
#   Subito dopo, fai un BACKUP FUORI DAL REPOSITORY (chiavetta USB, password   #
#   manager, cloud cifrato) di:                                                #
#     - android/release.keystore                                               #
#     - la password che stai per scegliere                                     #
#                                                                              #
#   Git ignora questi file: NON finiscono su GitHub, quindi il backup è solo   #
#   tuo.                                                                       #
#                                                                              #
################################################################################${C_OFF}

MSG

PASS=""
while :; do
  read -r -s -p "Scegli la password del keystore (almeno 6 caratteri, senza accenti né spazi): " PASS; echo
  read -r -s -p "Ripeti la password: " PASS2; echo
  if [ "$PASS" != "$PASS2" ]; then
    warn "Le due password non coincidono, riprova."
  elif [ -n "$(printf '%s' "$PASS" | LC_ALL=C tr -d '\041-\176')" ]; then
    # Gradle legge keystore.properties in ISO-8859-1: lettere accentate o spazi romperebbero la firma.
    warn "Usa solo lettere senza accento, numeri e simboli comuni (niente spazi né à è ì ò ù), riprova."
  elif [ "${#PASS}" -lt 6 ]; then
    warn "Password troppo corta (minimo 6 caratteri), riprova."
  else
    break
  fi
done
unset PASS2

info "Creo $KEYSTORE (RSA 2048, validità 10000 giorni, alias $ALIAS)…"
# La password passa via variabile d'ambiente, non compare nella lista dei processi.
# Formato PKCS12 (predefinito in JDK 17): password chiave = password keystore.
RMS_KS_PASS="$PASS" keytool -genkeypair \
  -keystore "$KEYSTORE" \
  -alias "$ALIAS" \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -storepass:env RMS_KS_PASS -keypass:env RMS_KS_PASS \
  -dname "CN=Trattoria RMS, O=Trattoria, C=IT" \
  -noprompt >/dev/null

# Nel formato .properties la barra rovesciata va raddoppiata.
ESC_PASS="$(printf '%s' "$PASS" | sed 's/\\/\\\\/g')"
umask 077
cat > "$PROPS" <<PROPS_EOF
# Generato da scripts/android/create-keystore.sh — NON va su git (vedi .gitignore).
# storeFile è relativo alla cartella android/.
storeFile=release.keystore
storePassword=$ESC_PASS
keyAlias=$ALIAS
keyPassword=$ESC_PASS
PROPS_EOF
chmod 600 "$PROPS" "$KEYSTORE"
FINGERPRINT="$(RMS_KS_PASS="$PASS" keytool -list -v -keystore "$KEYSTORE" -alias "$ALIAS" \
  -storepass:env RMS_KS_PASS 2>/dev/null | grep 'SHA256:' || true)"
unset PASS ESC_PASS

ok "Creati:"
echo "    $KEYSTORE"
echo "    $PROPS"
echo
echo "Impronta del certificato (annotala insieme al backup):"
echo "${FINGERPRINT:-  (non disponibile)}"
echo
warn "ORA fai il backup di android/release.keystore e della password FUORI dal repository."
echo "Poi compila la release con: scripts/android/build.sh release"
