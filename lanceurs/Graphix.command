#!/bin/bash
cd "$(dirname "$0")" || exit 1
xattr -dr com.apple.quarantine runtime 2>/dev/null
[ "$(uname -m)" = arm64 ] && N=runtime/node-arm64 || N=runtime/node-x64
exec "$N" server/index.js "$@"
