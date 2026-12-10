#!/usr/bin/env bash
# Atualiza/importa feeds GTFS oficiais e reconstrói o índice de roteamento.
#   ./scripts/transit.sh update                      -> baixa o GTFS oficial BHTRANS/SUMOB (dados.pbh.gov.br, CC-BY)
#   ./scripts/transit.sh import arquivo.zip id CARD  -> importa outro GTFS (ex.: metropolitano fornecido oficialmente), CARD = BHBUS|OTIMO
set -euo pipefail
cd "$(dirname "$0")/.."
BH_URL="https://s3.amazonaws.com/mobilibus-uploads/gtfs/GTFSBHTRANS.zip"
build() { # zip feedId card url
  local tmp; tmp=$(mktemp -d)
  unzip -q -o "$1" -d "$tmp"
  NODE_OPTIONS=--max-old-space-size=6144 npx tsx scripts/build-transit.ts "$tmp" "$2" "$3" "$4"
  rm -rf "$tmp"
}
case "${1:-}" in
  update)
    tmp=$(mktemp -d)
    echo "Baixando GTFS oficial BHTRANS ($BH_URL)…"
    curl -fsSL -A "NexoraPeople/0.1" -o "$tmp/bh.zip" "$BH_URL"
    build "$tmp/bh.zip" bhtrans BHBUS "$BH_URL"
    rm -rf "$tmp"
    echo "Concluído. Reinicie o servidor para carregar a nova rede." ;;
  import)
    [ $# -ge 4 ] || { echo "uso: transit.sh import arquivo.zip feedId BHBUS|OTIMO"; exit 1; }
    build "$2" "$3" "$4" "file:$(basename "$2")" ;;
  *) echo "uso: transit.sh update | import arquivo.zip feedId BHBUS|OTIMO"; exit 1 ;;
esac
