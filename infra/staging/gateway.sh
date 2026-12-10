#!/bin/sh
set -eu
. /opt/safarai/hosted-origin.sh
origin=${STAGING_ORIGIN:?Set a staging origin}
if [ "$origin" = 'http://localhost:3000' ]; then
  names='localhost 127.0.0.1'
  forwarded_host='$http_host'
  scheme='$scheme'
else
  validate_hosted_origin "$origin" || { echo 'Invalid hosted staging origin' >&2; exit 1; }
  names=$hostname
  forwarded_host=$authority
  scheme=https
fi
sed -e "s|@ORIGIN@|$origin|g" -e "s|@SERVER_NAMES@|$names|g" \
    -e "s|@AUTHORITY@|$forwarded_host|g" -e "s|@SCHEME@|$scheme|g" \
    /opt/safarai/nginx.conf > /tmp/safarai-nginx.conf
exec nginx -c /tmp/safarai-nginx.conf -g 'daemon off;'
