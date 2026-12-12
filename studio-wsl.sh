#!/bin/sh
# A Linux-local runtime keeps npm and private project state off the Windows mount.
set -eu
umask 077
cd "$(dirname "$0")"
cache="${XDG_CACHE_HOME:-$HOME/.cache}/tls-studio"
export STUDIO_DATA="${XDG_STATE_HOME:-$HOME/.local/state}/tls-studio"
export STUDIO_PORT="${STUDIO_PORT:-9191}"
mkdir -p "$cache" "$STUDIO_DATA"
runtime="$cache/mini-lab"
mkdir -p "$runtime/studio/locales" "$runtime/tlsbench"
if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1 ||
   ! node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 24 && process.platform==='linux' ? 0 : 1)"
then
  case "$(uname -m)" in
    x86_64) arch=x64; hash=dde10a3a9dc4b3a942ecd0aef322dd9ed3ad869eebe7988cfba8101efd6ea937 ;;
    aarch64|arm64) arch=arm64; hash=b6f6681e3560e4d61ffbcd6686e25640624276f4b6b28015647bbeee0fb9a5a8 ;;
    *) echo 'Installer Node.js 24 et npm pour cette architecture.' >&2; exit 1 ;;
  esac
  base="node-v24.24.0-linux-$arch"
  if [ ! -x "$cache/$base/bin/node" ]; then
    echo 'Téléchargement de Node.js 24.24.0 dans le cache Linux.'
    for tool in curl tar gzip sha256sum; do
      command -v "$tool" >/dev/null 2>&1 || { echo "Installer cet outil Linux pour continuer · $tool" >&2; exit 1; }
    done
    archive=$(mktemp "$cache/download.XXXXXXXX")
    trap 'rm -f -- "$archive"' EXIT
    curl -fsSL --proto '=https' --proto-redir '=https' --retry 2 --max-time 180 \
      "https://nodejs.org/dist/v24.24.0/$base.tar.gz" -o "$archive"
    printf '%s  %s\n' "$hash" "$archive" | sha256sum -c -
    tar -xzf "$archive" -C "$cache"
    rm -f -- "$archive"
    trap - EXIT
  fi
  export PATH="$cache/$base/bin:$PATH"
fi
cp studio/*.js studio/*.html studio/*.css studio/package*.json studio/example.json "$runtime/studio/"
for file in "$runtime/studio/locales/"*.json; do
  if [ -f "$file" ] && [ ! -f "studio/locales/${file##*/}" ]; then rm -f -- "$file"; fi
done
cp studio/locales/*.json "$runtime/studio/locales/"
cp tlsbench/wire.cjs tlsbench/session.cjs "$runtime/tlsbench/"
cd "$runtime/studio"
if ! cmp -s package-lock.json .installed-lock || [ ! -f node_modules/ws/index.js ]; then
  npm ci --ignore-scripts --no-audit --no-fund
  cp package-lock.json .installed-lock
fi
if ! "${OPENSSL_BIN:-openssl}" list -signature-algorithms 2>/dev/null | grep -qi ML-DSA-65; then
  echo 'OpenSSL 3.5+ est requis pour les essais ML-DSA. Le comparateur et les exports restent disponibles.'
fi
echo "Ouvrir http://127.0.0.1:$STUDIO_PORT/ dans le navigateur Windows. Ctrl+C pour arrêter."
exec node index.js
