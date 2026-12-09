#!/bin/sh
set -eu
. /usr/local/lib/safarai/read-secret.sh

db_password=$(read_secret postgres_migrator)
DATABASE_URL="postgresql://safarai_migrator:$db_password@postgres:5432/safarai_staging?schema=public"
DIRECT_URL="$DATABASE_URL"
export DATABASE_URL DIRECT_URL
unset db_password

schema=prisma/schema.prisma
prisma=./node_modules/.bin/prisma
"$prisma" migrate deploy --schema "$schema"
"$prisma" db execute --schema "$schema" --file /usr/local/lib/safarai/runtime-grants.sql
"$prisma" migrate status --schema "$schema"
