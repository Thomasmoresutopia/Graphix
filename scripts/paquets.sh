#!/usr/bin/env bash
# Fabrique paquets/Volubile-Windows.zip et paquets/Volubile-Mac.zip, avec Node.js inclus (Linux ou Mac).
set -euo pipefail
cd "$(dirname "$0")/.."
V="${NODE_VERSION:-v26.15.1}"; SRC="$PWD"; OUT="$SRC/paquets"; T="$(mktemp -d)"; mkdir -p "$OUT"
cd "$T"
curl -sfO "https://nodejs.org/dist/$V/SHASUMS256.txt"
for f in "node-$V-win-x64.zip" "node-$V-darwin-arm64.tar.gz" "node-$V-darwin-x64.tar.gz"; do
  curl -sfO "https://nodejs.org/dist/$V/$f"
  grep " $f\$" SHASUMS256.txt | { command -v sha256sum >/dev/null && sha256sum -c - || shasum -a 256 -c -; }
done
for d in Volubile-Windows Volubile-Mac; do mkdir -p "$d/runtime"; cp -R "$SRC"/{public,server,tests,package.json,README.md,captures} "$d/"; done
cp "$SRC/lanceurs/Volubile.cmd" Volubile-Windows/
cp "$SRC/lanceurs/Volubile.command" Volubile-Mac/; chmod +x Volubile-Mac/Volubile.command
unzip -qj "node-$V-win-x64.zip" "node-$V-win-x64/node.exe" "node-$V-win-x64/LICENSE" -d Volubile-Windows/runtime
mv Volubile-Windows/runtime/LICENSE Volubile-Windows/runtime/LICENSE-node.txt
cp Volubile-Windows/runtime/LICENSE-node.txt Volubile-Mac/runtime/
for a in arm64 x64; do tar xzf "node-$V-darwin-$a.tar.gz" "node-$V-darwin-$a/bin/node"; mv "node-$V-darwin-$a/bin/node" "Volubile-Mac/runtime/node-$a"; done
for d in Volubile-Windows Volubile-Mac; do zip -qr "$d.zip" "$d"; mv -f "$d.zip" "$OUT/"; done
echo "Paquets prêts dans $OUT"
