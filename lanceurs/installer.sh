#!/bin/sh
# Installe Graphix pour l'utilisateur courant, sans droits d'administrateur.
set -eu
B="${XDG_DATA_HOME:-${HOME:?}/.local/share}"; APP="$B/graphix"; BIN="$HOME/.local/bin"
retirer() { rm -rf "${APP:?}"; rm -f "$BIN/graphix" "$B/applications/graphix.desktop" "$B/icons/hicolor/scalable/apps/graphix.svg"; }
ancien() { rm -rf "$B/volubile"; rm -f "$BIN/volubile" "$B/applications/volubile.desktop" "$B/icons/hicolor/scalable/apps/volubile.svg"; } # premier nom de l'application
if [ "${1:-}" = "--desinstaller" ]; then retirer; echo "Graphix est désinstallé. Vos projets restent dans $HOME/Graphix."; exit 0; fi
cd "$(dirname "$0")"
sh ./graphix --verifier >/dev/null || exit 1
retirer; ancien; mkdir -p "$APP" "$BIN" "$B/applications" "$B/icons/hicolor/scalable/apps"
cp -R public server runtime graphix package.json README.md "$APP/"
ln -s "$APP/graphix" "$BIN/graphix"
cp public/icone.svg "$B/icons/hicolor/scalable/apps/graphix.svg"
sed "s|^Exec=.*|Exec=\"$APP/graphix\" --menu|" graphix.desktop > "$B/applications/graphix.desktop"
command -v update-desktop-database >/dev/null 2>&1 && update-desktop-database "$B/applications" 2>/dev/null || true
echo "Graphix est installé : cherchez-le dans le menu des applications, ou tapez : $BIN/graphix"
