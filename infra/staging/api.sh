#!/bin/sh
set -eu
. /usr/local/lib/safarai/read-secret.sh

db_password=$(read_secret postgres_runtime)
redis_password=$(read_secret redis_password)
JWT_SECRET=$(read_secret jwt_access)
JWT_REFRESH_SECRET=$(read_secret jwt_refresh)
if [ "$JWT_SECRET" = "$JWT_REFRESH_SECRET" ]; then
  echo 'Staging requires distinct JWT secrets' >&2
  exit 1
fi
DATABASE_URL="postgresql://safarai_runtime:$db_password@postgres:5432/safarai_staging?schema=public"
REDIS_URL="redis://:$redis_password@redis:6379/0"
export DATABASE_URL REDIS_URL JWT_SECRET JWT_REFRESH_SECRET
unset db_password redis_password
exec "$@"
