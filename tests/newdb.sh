#!/bin/sh
# Makes a clean local database with the stand-in and the migrations: tests/newdb.sh NAME
set -e
cd "$(dirname "$0")/.."
: "${PGURL:=postgres://postgres@127.0.0.1:5499}"
psql -q "$PGURL/postgres" -c "drop database if exists \"$1\"" -c "create database \"$1\"" 2>/dev/null
for f in tests/supabase-stub.sql supabase/migrations/*.sql; do psql -q -v ON_ERROR_STOP=1 -1 "$PGURL/$1" -f "$f"; done
