#!/usr/bin/env bash
# Runs the SQL regression files in tests/*.sql against a database that has every migration applied.
# Each file rolls back its own fixtures. Never point this at production.
set -euo pipefail
url="${SQL_TEST_DATABASE_URL:?Set SQL_TEST_DATABASE_URL to a disposable database with the migrations applied}"
case "$url" in *nltzkjredsydkajckila*|*evvohjojhiskocopejhv*) echo "Refusing to run tests against a hosted Vardren project." >&2; exit 1;; esac
cd "$(dirname "$0")/.."
for file in tests/*.sql; do
  echo "== $file"
  psql "$url" -v ON_ERROR_STOP=1 -q -f "$file"
done
