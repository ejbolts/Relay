#!/usr/bin/env bash
# After a merge: records the sample data from this checkout's server, compares the stand-in with
# that server for each account (as recorded, and after every kind of change), and builds dist.
#   refresh.sh [accounts]      everything; by default for new, regular, heavy and edge
#   refresh.sh --no-record …   keeps the data, for a change in the stand-in alone
# A difference is printed and makes the script fail, but only after the build is there to look at.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
export TZ=UTC
work="$here/capture/output"
mkdir -p "$work"
ln -sfn ../frontend/node_modules "$here/node_modules"
if [ "${1:-}" = --no-record ]; then shift; else "$here/capture/run.sh" capture.py; fi
[ $# -gt 0 ] || set -- new regular heavy edge
differs=0
for account in "$@"; do
  log="$work/$account-log.json" answers="$work/$account-answers.json"
  "$here/capture/run.sh" replay.py "$account" "$answers"
  node "$here/check/compare.mjs" "$account" "$answers" || differs=1
  node "$here/check/changes.mjs" "$account" "$log" 2>/dev/null >"$work/$account-refused.txt"
  "$here/capture/run.sh" replay.py "$account" "$answers" "$log"
  node "$here/check/compare.mjs" "$account" "$answers" "$log" 2>/dev/null || differs=1
done
"$here/build.sh"
[ $differs = 0 ] || { echo "The stand-in answers differently from the server: see above." >&2; exit 1; }
