#!/bin/sh
# Installe Volubile pour l'utilisateur courant, sans droits d'administrateur.
set -eu
B="${XDG_DATA_HOME:-${HOME:?}/.local/share}"; APP="$B/volubile"; BIN="$HOME/.local/bin"
retirer() { rm -rf "${APP:?}"; rm -f "$BIN/volubile" "$B/applications/volubile.desktop" "$B/icons/hicolor/scalable/apps/volubile.svg"; }
if [ "${1:-}" = "--desinstaller" ]; then retirer; echo "Volubile est désinstallé. Vos projets restent dans $HOME/Volubile."; exit 0; fi
cd "$(dirname "$0")"
sh ./volubile --verifier >/dev/null || exit 1
retirer; mkdir -p "$APP" "$BIN" "$B/applications" "$B/icons/hicolor/scalable/apps"
cp -R public server runtime volubile package.json README.md "$APP/"
ln -s "$APP/volubile" "$BIN/volubile"
cp public/icone.svg "$B/icons/hicolor/scalable/apps/volubile.svg"
sed "s|^Exec=.*|Exec=\"$APP/volubile\" --menu|" volubile.desktop > "$B/applications/volubile.desktop"
command -v update-desktop-database >/dev/null 2>&1 && update-desktop-database "$B/applications" 2>/dev/null || true
echo "Volubile est installé : cherchez-le dans le menu des applications, ou tapez : $BIN/volubile"
