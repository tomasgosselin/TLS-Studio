#!/bin/sh
set -eu
cd "$(dirname "$0")"
cache="${XDG_CACHE_HOME:-$HOME/.cache}/tls-studio"
for node in "$cache"/node-v24.24.0-linux-*/bin/node; do
  if [ -x "$node" ]; then exec "$node" studio/reset-cli.js --wsl "$@"; fi
done
if command -v node >/dev/null 2>&1; then exec node studio/reset-cli.js --wsl "$@"; fi
echo 'Node.js absent. Lancer le studio une première fois pour préparer le moteur local.' >&2
exit 1
