#!/usr/bin/env bash
# Fabrique les paquets Windows, Mac et Linux dans paquets/, avec Node.js inclus. À lancer sous Linux ou Mac (le .deb demande dpkg-deb).
set -euo pipefail
cd "$(dirname "$0")/.."
V="${NODE_VERSION:-v26.15.1}"; VL="${NODE_LINUX:-v24.24.0}" # Node 26 demande libatomic, absente de plusieurs distributions : Linux garde la 24
SRC="$PWD"; OUT="$SRC/paquets"; T="$(mktemp -d)"; mkdir -p "$OUT"
cd "$T"
recuperer() {
  curl -sfO "https://nodejs.org/dist/$1/$2"
  curl -sf "https://nodejs.org/dist/$1/SHASUMS256.txt" | grep " $2\$" | { command -v sha256sum >/dev/null && sha256sum -c - || shasum -a 256 -c -; }
}
for f in "node-$V-win-x64.zip" "node-$V-darwin-arm64.tar.gz" "node-$V-darwin-x64.tar.gz"; do
  recuperer "$V" "$f"
done
for a in x64 arm64; do recuperer "$VL" "node-$VL-linux-$a.tar.gz"; done
for d in Volubile-Windows Volubile-Mac Volubile-Linux; do mkdir -p "$d/runtime"; cp -R "$SRC"/{public,server,tests,package.json,README.md,captures} "$d/"; done
cp "$SRC/lanceurs/Volubile.cmd" Volubile-Windows/
cp "$SRC/lanceurs/Volubile.command" Volubile-Mac/; chmod +x Volubile-Mac/Volubile.command
unzip -qj "node-$V-win-x64.zip" "node-$V-win-x64/node.exe" "node-$V-win-x64/LICENSE" -d Volubile-Windows/runtime
mv Volubile-Windows/runtime/LICENSE Volubile-Windows/runtime/LICENSE-node.txt
cp Volubile-Windows/runtime/LICENSE-node.txt Volubile-Mac/runtime/
for a in arm64 x64; do tar xzf "node-$V-darwin-$a.tar.gz" "node-$V-darwin-$a/bin/node"; mv "node-$V-darwin-$a/bin/node" "Volubile-Mac/runtime/node-$a"; done
for d in Volubile-Windows Volubile-Mac; do zip -qr "$d.zip" "$d"; mv -f "$d.zip" "$OUT/"; done
# Linux : archive avec installateur, puis .deb
L=Volubile-Linux
for a in x64 arm64; do tar xzf "node-$VL-linux-$a.tar.gz" "node-$VL-linux-$a/bin/node"; mv "node-$VL-linux-$a/bin/node" "$L/runtime/node-$a"; done
cp Volubile-Windows/runtime/LICENSE-node.txt "$L/runtime/"; cp "$SRC"/lanceurs/{volubile,volubile.desktop,installer.sh} "$L/"; chmod +x "$L/volubile" "$L/installer.sh"
tar czf "$OUT/Volubile-Linux.tar.gz" --owner=0 --group=0 "$L"
if command -v dpkg-deb >/dev/null; then
  D="$T/deb"; mkdir -p "$D/DEBIAN" "$D/opt/volubile" "$D/usr/bin" "$D/usr/share/applications" "$D/usr/share/icons/hicolor/scalable/apps"
  cp -R "$L"/{public,server,runtime,volubile,package.json,README.md} "$D/opt/volubile/"; rm "$D/opt/volubile/runtime/node-arm64"; ln -s /opt/volubile/volubile "$D/usr/bin/volubile"
  cp "$L/volubile.desktop" "$D/usr/share/applications/"; cp "$SRC/public/icone.svg" "$D/usr/share/icons/hicolor/scalable/apps/volubile.svg"
  VER="$(sed -n 's/.*"version": "\(.*\)".*/\1/p' "$SRC/package.json")"
  printf 'Package: volubile\nVersion: %s\nArchitecture: amd64\nMaintainer: Volubile <https://github.com/Thomasmoresutopia/Graphix>\nInstalled-Size: %s\nDepends: libc6 (>= 2.28), libstdc++6, libgcc-s1 | libgcc1, xdg-utils\nRecommends: google-chrome-stable | microsoft-edge-stable | chromium | chromium-browser\nSection: graphics\nPriority: optional\nHomepage: https://github.com/Thomasmoresutopia/Graphix\nDescription: Infographie et motion design a la voix ou par un agent IA\n Editeur local pilote a la souris, au texte, a la voix ou par un agent MCP.\n' "$VER" "$(du -sk "$D/opt" | cut -f1)" > "$D/DEBIAN/control"
  chmod -R u=rwX,go=rX "$D"; dpkg-deb --build --root-owner-group "$D" "$OUT/volubile_amd64.deb" >/dev/null
fi
echo "Paquets prêts dans $OUT"
