#!/bin/sh
(
set -eu
. /opt/safarai/read-secret.sh

runtime_password=$(read_secret postgres_runtime)
migrator_password=$(read_secret postgres_migrator)
bootstrap_password=$(read_secret postgres_bootstrap)
if [ "$runtime_password" = "$migrator_password" ] ||
   [ "$bootstrap_password" = "$migrator_password" ] ||
   [ "$bootstrap_password" = "$runtime_password" ]; then
  echo 'Staging requires distinct PostgreSQL role passwords' >&2
  exit 1
fi
unset bootstrap_password
export runtime_password migrator_password
psql --no-psqlrc --set=ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<'SQL'
\getenv runtime_password runtime_password
\getenv migrator_password migrator_password
SET log_min_error_statement = 'panic';
BEGIN;
CREATE EXTENSION IF NOT EXISTS postgis WITH SCHEMA public;
CREATE ROLE safarai_migrator LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD :'migrator_password';
CREATE ROLE safarai_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD :'runtime_password';
REVOKE ALL ON DATABASE safarai_staging FROM PUBLIC;
GRANT CONNECT ON DATABASE safarai_staging TO safarai_runtime;
GRANT CONNECT, CREATE ON DATABASE safarai_staging TO safarai_migrator;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO safarai_runtime;
GRANT USAGE, CREATE ON SCHEMA public TO safarai_migrator;
ALTER DEFAULT PRIVILEGES FOR ROLE safarai_migrator IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO safarai_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE safarai_migrator IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO safarai_runtime;
COMMIT;
SQL
)
