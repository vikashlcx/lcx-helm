#!/usr/bin/env bash
# Runs the migration twice (it must be safe to re-run), then the access-rule checks.
# Uses the usual PGHOST / PGPORT / PGUSER / PGPASSWORD / PGDATABASE settings.
set -eo pipefail
cd "$(dirname "$0")/../.."
psql -v ON_ERROR_STOP=1 -q -f tests/sql/auth-stub.sql
# every migration, in order, applied twice: each must be safe to re-run
for pass in 1 2; do
  for f in supabase/migrations/*.sql; do psql -v ON_ERROR_STOP=1 -q -f "$f"; done
done
psql -v ON_ERROR_STOP=1 -q -f supabase/first-admin.sql
psql -v ON_ERROR_STOP=1 -q -At -f tests/sql/rls.test.sql | grep -v "^$" || exit 1
psql -v ON_ERROR_STOP=1 -q -At -f tests/sql/connectors.test.sql | grep -v "^$" || exit 1
