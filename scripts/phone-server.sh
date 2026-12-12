#!/bin/bash
# Cambia l'indirizzo del server nell'app Android (it.trattoria.rms) sul telefono collegato via USB.
#
#   scripts/phone-server.sh                 → mostra l'indirizzo attuale e i profili
#   scripts/phone-server.sh ristorante      → profilo salvato
#   scripts/phone-server.sh casa
#   scripts/phone-server.sh http://IP:PORTA → indirizzo qualsiasi
#
# Chiude l'app, riscrive server_url in shared_prefs/rms_shell.xml e la riapre.
set -euo pipefail

ADB="$HOME/Library/Android/sdk/platform-tools/adb"
PKG=it.trattoria.rms
PREFS=shared_prefs/rms_shell.xml

# Profili salvati (nome → indirizzo)
profile() {
  case "$1" in
    ristorante) echo "http://192.168.1.167:3000" ;;  # Wi-Fi del ristorante (salvato 2026-12-11)
    casa)       echo "http://192.168.0.145:3000" ;;  # Wi-Fi di casa
    *)          return 1 ;;
  esac
}

current() { "$ADB" shell run-as "$PKG" cat "$PREFS" | sed -n 's/.*name="server_url">\(.*\)<\/string>.*/\1/p'; }

if [ $# -eq 0 ]; then
  echo "Telefono ora:  $(current)"
  echo "Profili:       ristorante = $(profile ristorante)"
  echo "               casa       = $(profile casa)"
  exit 0
fi

URL=$(profile "$1" || echo "$1")
case "$URL" in http://*|https://*) ;; *) echo "Indirizzo non valido: $1" >&2; exit 1 ;; esac
URL=${URL%/}

"$ADB" shell am force-stop "$PKG"
TMP=$(mktemp)
"$ADB" shell run-as "$PKG" cat "$PREFS" | sed "s#name=\"server_url\">[^<]*<#name=\"server_url\">$URL<#" > "$TMP"
grep -q "server_url\">$URL<" "$TMP" || { echo "server_url non trovato nelle preferenze" >&2; rm -f "$TMP"; exit 1; }
"$ADB" push "$TMP" /data/local/tmp/rms_shell.xml >/dev/null
"$ADB" shell chmod 644 /data/local/tmp/rms_shell.xml
"$ADB" shell run-as "$PKG" cp /data/local/tmp/rms_shell.xml "$PREFS"
"$ADB" shell rm /data/local/tmp/rms_shell.xml
rm -f "$TMP"
"$ADB" shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
echo "Telefono ora:  $(current)"
