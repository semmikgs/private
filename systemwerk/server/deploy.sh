#!/usr/bin/env bash
# Systemwerk auf den Server bringen / aktualisieren.
#
# Holt nur den Ordner "systemwerk" aus dem privaten Repo semmikgs/private
# (Sparse-Checkout) und kopiert die ÖFFENTLICHEN Dateien in das Web-Verzeichnis.
# Nicht ausgeliefert werden: server/, tests/, *.md, meta.json (Anleitungen, SQL, Tests).
#
# Aufruf:   ./deploy.sh            (Werte unten oder per Umgebungsvariable anpassen)
# Cron:     */5 * * * * /pfad/zu/deploy.sh >> ~/logs/systemwerk-deploy.log 2>&1
set -euo pipefail
command -v rsync >/dev/null || { echo "rsync fehlt: sudo apt install rsync"; exit 1; }

REPO="${REPO:-git@github.com:semmikgs/private.git}"   # Deploy-Key mit Lesezugriff nötig (Repo ist privat)
QUELLE="${QUELLE:-$HOME/quellen/private}"             # lokaler Sparse-Checkout
ZIEL="${ZIEL:-/srv/lehrkram/systemwerk}"              # Ordner, den Caddy unter /systemwerk/ ausliefert
ZWEIG="${ZWEIG:-main}"

if [ ! -d "$QUELLE/.git" ]; then
  echo "Erstes Holen von $REPO nach $QUELLE …"
  mkdir -p "$(dirname "$QUELLE")"
  git clone --depth 1 --filter=blob:none --no-checkout --branch "$ZWEIG" "$REPO" "$QUELLE"
  git -C "$QUELLE" sparse-checkout set systemwerk
  git -C "$QUELLE" checkout "$ZWEIG"
else
  git -C "$QUELLE" fetch -q --depth 1 origin "$ZWEIG"
  git -C "$QUELLE" reset -q --hard "origin/$ZWEIG"
fi

mkdir -p "$ZIEL"
rsync -a --delete \
  --exclude 'server/' --exclude 'tests/' --exclude '*.md' --exclude 'meta.json' \
  "$QUELLE/systemwerk/" "$ZIEL/"

# Nur melden, wenn sich das SQL seit dem letzten Einspielen geändert hat (wird NICHT automatisch eingespielt)
STAND="$ZIEL/../.systemwerk-sql.sha"
NEU="$(sha256sum "$QUELLE/systemwerk/server/lehrkram.sql" | cut -d' ' -f1)"
if [ ! -f "$STAND" ] || [ "$(cat "$STAND")" != "$NEU" ]; then
  echo "HINWEIS: systemwerk/server/lehrkram.sql ist neu oder geändert – bitte einspielen (siehe ANLEITUNG.md, Schritt 3) und danach:"
  echo "         echo $NEU > $STAND"
fi
echo "Systemwerk aktualisiert: $(git -C "$QUELLE" log -1 --format='%h %cd' --date=short) → $ZIEL"
