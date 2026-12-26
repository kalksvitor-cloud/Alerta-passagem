#!/usr/bin/env bash
# Junta app e testes numa pasta temporária e roda tudo. Os testes de tela pedem Playwright com Chromium.
set -euo pipefail
raiz="$(cd "$(dirname "$0")/.." && pwd)"; tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/app"; cp -r "$raiz/public/pulse/." "$raiz/pulse/testes/." "$raiz/pulse/sw-lista.mjs" "$tmp/app/"
cd "$tmp/app"; node sw-lista.mjs --conferir; node --test
if [ "${1:-}" != "--rapido" ]; then node pulse.e2e.js; fi
