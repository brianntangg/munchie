#!/bin/sh
# Applies supabase/migrations in order, once each, then seed.sql on a fresh database.
# Runs on every `docker compose up`; already applied migrations are skipped.
set -eu
export PGHOST=db PGUSER=postgres PGDATABASE=postgres PGPASSWORD="$POSTGRES_PASSWORD"
psql -v ON_ERROR_STOP=1 -q -c "create schema if not exists supabase_migrations;
  create table if not exists supabase_migrations.schema_migrations (version text primary key, applied_at timestamptz default now());"
fresh=$(psql -tA -c "select count(*) = 0 from supabase_migrations.schema_migrations")
for file in /migrations/*.sql; do
  version=$(basename "$file" .sql)
  if [ "$(psql -tA -c "select count(*) from supabase_migrations.schema_migrations where version = '$version'")" = "0" ]; then
    echo "Applying $version"
    psql -v ON_ERROR_STOP=1 -q -1 -f "$file"
    psql -q -c "insert into supabase_migrations.schema_migrations (version) values ('$version')"
  fi
done
if [ "$fresh" = "t" ] && [ -f /seed.sql ]; then
  echo "Seeding demo data"
  psql -v ON_ERROR_STOP=1 -q -1 -f /seed.sql
fi
# PostgREST caches the schema; tell it about the new tables.
psql -q -c "notify pgrst, 'reload schema'"
echo "Database ready"
