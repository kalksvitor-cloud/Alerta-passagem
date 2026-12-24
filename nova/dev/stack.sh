#!/usr/bin/env bash
# Sobe um backend compatível com o Supabase só para testes locais:
# PostgreSQL + GoTrue (auth) + PostgREST oficiais, atrás de dev/gateway.mjs.
# Uso: dev/stack.sh <pasta-de-trabalho>   (Linux x86-64, PostgreSQL 16, como root)
set -euo pipefail
W=$(mkdir -p "$1" && cd "$1" && pwd); HERE=$(cd "$(dirname "$0")" && pwd)
PGB=${PGB:-/usr/lib/postgresql/16/bin}; export PGHOST=127.0.0.1 PGPORT=54329
JWT=segredo-apenas-para-testes-locais-0123456789
[ -x "$W/auth/auth" ] || { mkdir -p "$W/auth"; curl -sfL https://github.com/supabase/auth/releases/download/v2.180.0/auth-v2.180.0-x86.tar.gz | tar xz -C "$W/auth"; }
[ -x "$W/postgrest" ] || curl -sfL https://github.com/PostgREST/postgrest/releases/download/v13.0.7/postgrest-v13.0.7-linux-static-x86-64.tar.xz | tar xJ -C "$W"
for p in gateway postgrest auth; do [ -f "$W/$p.pid" ] && kill "$(cat "$W/$p.pid")" 2>/dev/null || true; done
D=/var/tmp/nova-test-pg
[ -f $D/postmaster.pid ] && su postgres -c "$PGB/pg_ctl -D $D -m immediate -w stop" >/dev/null || true
rm -rf $D; su postgres -c "$PGB/initdb -D $D -A trust -E UTF8 --locale=C.UTF-8 >/dev/null && $PGB/pg_ctl -D $D -w -l $D/log -o '-p 54329 -k /tmp -c fsync=off' start >/dev/null"
psql -qU postgres -v ON_ERROR_STOP=1 <<SQL
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create role authenticator login noinherit; grant anon, authenticated, service_role to authenticator;
create role supabase_auth_admin login createrole; create schema auth authorization supabase_auth_admin;
alter role supabase_auth_admin set search_path = auth;
grant usage on schema auth, public to anon, authenticated, service_role; create publication supabase_realtime;
create role nova_owner login; grant create, usage on schema public to nova_owner; alter publication supabase_realtime owner to nova_owner;
alter default privileges for role nova_owner in schema public grant all on tables to anon, authenticated, service_role;
SQL
cd "$W/auth"
export GOTRUE_DB_DRIVER=postgres DATABASE_URL="postgres://supabase_auth_admin@127.0.0.1:54329/postgres?sslmode=disable" \
  GOTRUE_JWT_SECRET=$JWT GOTRUE_JWT_EXP=3600 GOTRUE_JWT_AUD=authenticated GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated GOTRUE_JWT_ADMIN_ROLES=service_role \
  API_EXTERNAL_URL=http://127.0.0.1:54321/auth/v1 GOTRUE_SITE_URL=http://127.0.0.1:4173 GOTRUE_API_HOST=127.0.0.1 PORT=54322 GOTRUE_API_PORT=54322 \
  GOTRUE_DISABLE_SIGNUP=false GOTRUE_MAILER_AUTOCONFIRM=true GOTRUE_EXTERNAL_EMAIL_ENABLED=true GOTRUE_LOG_LEVEL=warn GOTRUE_RATE_LIMIT_TOKEN_REFRESH=10000
./auth migrate >"$W/auth.log" 2>&1
# Como no Supabase hospedado, a migration roda SEM superusuário e só com leitura/gatilho em auth.users.
psql -qU postgres -c "grant usage on schema auth to nova_owner; grant select, references, trigger on auth.users to nova_owner; grant create on database postgres to nova_owner"
for f in "$HERE"/../supabase/migrations/*.sql; do psql -qU nova_owner -d postgres -v ON_ERROR_STOP=1 -f "$f"; done
nohup ./auth serve >>"$W/auth.log" 2>&1 & echo $! >"$W/auth.pid"
PGRST_DB_URI="postgres://authenticator@127.0.0.1:54329/postgres" PGRST_DB_SCHEMAS=public PGRST_DB_ANON_ROLE=anon PGRST_JWT_SECRET=$JWT \
  PGRST_DB_MAX_ROWS=1000 PGRST_SERVER_PORT=54323 PGRST_SERVER_HOST=127.0.0.1 nohup "$W/postgrest" >"$W/postgrest.log" 2>&1 & echo $! >"$W/postgrest.pid"
nohup node "$HERE/gateway.mjs" >"$W/gateway.log" 2>&1 & echo $! >"$W/gateway.pid"
for i in $(seq 40); do curl -sf http://127.0.0.1:54321/auth/v1/health >/dev/null && curl -sf http://127.0.0.1:54323/ >/dev/null && { echo "pronto: http://127.0.0.1:54321"; exit 0; }; sleep .25; done
echo "falhou; veja $W/*.log"; exit 1
