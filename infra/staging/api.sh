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
if [ -n "${RECOVERY_SMTP_HOST:-}" ] || [ "${STAGING_AI_ENABLED:-0}" = 1 ]; then
  . /usr/local/lib/safarai/hosted-origin.sh
  validate_hosted_origin "$CORS_ORIGIN" || { echo "Invalid hosted staging origin" >&2; exit 1; }
fi
# Gmail credentials use their own format. Database, Redis and JWT mounts use read_secret above.
read_provider_secret() {
  node /usr/local/lib/safarai/provider-secret.cjs "/run/secrets/$1"
}
if [ -n "${RECOVERY_SMTP_HOST:-}" ]; then
  if [ "${RECOVERY_PUBLIC_ORIGIN:-}" != "$CORS_ORIGIN" ]; then
    echo 'Recovery origin must match the approved staging origin' >&2
    exit 1
  fi
  RECOVERY_SMTP_USER=$(read_provider_secret gmail_user)
  RECOVERY_SMTP_PASSWORD=$(read_provider_secret gmail_app_password)
  RECOVERY_EMAIL_FROM=$(read_provider_secret recovery_email_from)
  export RECOVERY_SMTP_USER RECOVERY_SMTP_PASSWORD RECOVERY_EMAIL_FROM
fi
if [ "${STAGING_AI_ENABLED:-0}" = 1 ]; then
  MISTRAL_API_KEY=$(read_provider_secret mistral_api_key)
  GEMINI_API_KEY=$(read_provider_secret gemini_api_key)
  export MISTRAL_API_KEY GEMINI_API_KEY
fi
exec "$@"
