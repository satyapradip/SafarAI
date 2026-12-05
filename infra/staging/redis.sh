#!/bin/sh
set -eu
. /opt/safarai/read-secret.sh

password=$(read_secret redis_password)
umask 077
config=$(mktemp /tmp/safarai-redis.XXXXXX)
printf 'requirepass %s\n' "$password" > "$config"
unset password
exec redis-server "$config" --bind 0.0.0.0 --protected-mode yes --dir /data \
  --appendonly yes --appendfsync everysec --maxmemory 192mb --maxmemory-policy noeviction
