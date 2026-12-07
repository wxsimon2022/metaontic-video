#!/bin/sh
# Build and install the current checkout into a local DSH profile.
set -eu

case "${1:-}" in
  -h|--help)
    printf '%s\n' 'Usage: sh scripts/install-local.sh [profile]' \
      'Build and install the current checkout. The default profile is desktop.'
    exit 0
    ;;
esac

if [ "$#" -gt 1 ]; then
  printf '%s\n' 'Usage: sh scripts/install-local.sh [profile]' >&2
  exit 2
fi

root=$(CDPATH='' cd -- "$(dirname -- "$0")/.." && pwd)
cd "$root"
exec node scripts/install-local.mjs "${1:-desktop}"
