# Validate the authority before interpolating it into the gateway configuration.
validate_hosted_origin() {
  case "$1" in https://*) ;; *) return 1 ;; esac
  authority=${1#https://}
  case "$authority" in ''|*[!a-z0-9.:-]*) return 1 ;; esac
  hostname=${authority%%:*}
  [ "${#hostname}" -le 253 ] || return 1
  printf '%s\n' "$hostname" | LC_ALL=C grep -Eq '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]([a-z0-9-]{0,61}[a-z0-9])?$' || return 1
  if [ "$authority" != "$hostname" ]; then
    port=${authority#*:}
    case "$port" in ''|0*|443|*[!0-9]*) return 1 ;; esac
    [ "${#port}" -le 5 ] && [ "$port" -le 65535 ] || return 1
  fi
}
