#!/usr/bin/env bash
# Creates the MatchDrawer Postgres role and database.
# Run as a user with sudo access to the postgres system user.
set -euo pipefail

DB_NAME="${DB_NAME:-matchdrawer}"
DB_USER="${DB_USER:-matchdrawer}"
DB_PASS="${DB_PASS:-$(openssl rand -hex 24)}"
DB_HOST="${DB_HOST:-127.0.0.1}"
DB_PORT="${DB_PORT:-5432}"

if ! command -v psql >/dev/null 2>&1; then
  echo "psql is not installed or not on PATH." >&2
  exit 1
fi

role_exists="$(sudo -u postgres psql -tAc "SELECT 1 FROM pg_roles WHERE rolname='${DB_USER}'" || true)"
if [ "${role_exists}" = "1" ]; then
  sudo -u postgres psql -v ON_ERROR_STOP=1 \
    -c "ALTER ROLE ${DB_USER} WITH LOGIN PASSWORD '${DB_PASS}';"
else
  sudo -u postgres psql -v ON_ERROR_STOP=1 \
    -c "CREATE ROLE ${DB_USER} WITH LOGIN PASSWORD '${DB_PASS}';"
fi

db_exists="$(sudo -u postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname='${DB_NAME}'" || true)"
if [ "${db_exists}" != "1" ]; then
  sudo -u postgres createdb -O "${DB_USER}" "${DB_NAME}"
fi

sudo -u postgres psql -d "${DB_NAME}" -v ON_ERROR_STOP=1 \
  -c "GRANT ALL ON SCHEMA public TO ${DB_USER};"

echo
echo "Database ready."
echo "Put this in server/.env.production:"
echo "DATABASE_URL=postgres://${DB_USER}:${DB_PASS}@${DB_HOST}:${DB_PORT}/${DB_NAME}"
echo
echo "Then run: pnpm db:migrate"
