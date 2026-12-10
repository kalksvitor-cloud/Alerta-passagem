#!/usr/bin/env bash
# Backup do banco. Com DATABASE_URL (PostgreSQL/Supabase) usa pg_dump; sem ele, copia a pasta do PGlite.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p backups
ts=$(date +%Y%m%d-%H%M%S)
if [ -n "${DATABASE_URL:-}" ]; then
  pg_dump --no-owner --format=custom "$DATABASE_URL" -f "backups/nexora-$ts.dump"
  echo "backups/nexora-$ts.dump"
else
  tar -czf "backups/nexora-pglite-$ts.tgz" -C data pglite
  echo "backups/nexora-pglite-$ts.tgz (pare o servidor antes para um backup consistente)"
fi
find backups -type f -mtime +30 -delete
