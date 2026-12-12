#!/bin/sh
set -eu
if [ -n "${WSL_DISTRO_NAME:-}" ]; then
  exec sh "$(dirname "$0")/studio-wsl.sh"
fi
cd "$(dirname "$0")/studio"
if ! command -v node >/dev/null 2>&1 || ! node -e "process.exit(Number(process.versions.node.split('.')[0]) < 24 ? 1 : 0)"; then
  echo 'Installer Node.js 24 et npm, ou utiliser docker compose up --build.'
  exit 1
fi
if ! node -e "require('ws')" >/dev/null 2>&1; then
  npm ci --ignore-scripts
fi
exec node index.js
