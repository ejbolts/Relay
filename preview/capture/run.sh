#!/usr/bin/env bash
# Runs a capture script with the backend of this checkout, its clock on the sample's day.
#   run.sh capture.py [arguments]
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/../.." && pwd)"
work="$here/output"
mkdir -p "$work"
[ "$work/clock.so" -nt "$here/fixed_clock.c" ] ||
  gcc -shared -fPIC -O2 -o "$work/clock.so" "$here/fixed_clock.c" -ldl
export PREVIEW_SNAPSHOT="${PREVIEW_SNAPSHOT:-/tmp/relay-sample}"
export PREVIEW_CLOCK="$(date -u -d '2026-12-23 18:00:00' +%s)" PREVIEW_CLOCK_FROM="$(date +%s)"
export PREVIEW_VERSION="$(sed -n 's/^ *"version": "\(.*\)".*/\1/p' "$root/frontend/release.json" | head -1)"
export PYTHONPATH="$root/backend:$here" TZ=UTC
python="${RELAY_PYTHON:-$root/.venv/bin/python}"
script="$1"
shift
cd "$root"
LD_PRELOAD="$work/clock.so" exec "$python" "$here/$script" "$@"
