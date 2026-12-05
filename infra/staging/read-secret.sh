#!/bin/sh

# Store one randomly generated 64-character hex value per mounted file.
read_secret() {
  secret=$(cat "/run/secrets/$1" 2>/dev/null) || secret=
  case "$secret" in
    ''|*[!a-fA-F0-9]*) printf 'Invalid or unreadable staging secret: %s\n' "$1" >&2; return 1 ;;
  esac
  if [ "${#secret}" -ne 64 ]; then
    printf 'Invalid staging secret length: %s\n' "$1" >&2
    return 1
  fi
  printf '%s' "$secret"
}
