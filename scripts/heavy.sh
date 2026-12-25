#!/usr/bin/env bash
# heavy.sh <command …>: runs a heavy command (tsc, vite build, vitest, jest, pytest, a long browser script) once one of
# a few places is free, first come first served, so that the machine is not asked for 60 things at once. Otherwise it
# behaves like the command. Don't put anything in it that only waits (for a lock, a server, a quiet machine): wait
# first, then take a place. Nested use runs straight through.
[ -n "${RELAY_HEAVY:-}" ] && exec "$@"
export RELAY_HEAVY=1
d=/tmp/relay-review/heavy
exec 8>"$d/line.lock"; flock 8
while :; do
  slots="5 6 7"; [ "$(date -u +%H%M)" -ge 0312 ] && slots="1 2 3 4 5 6 7"
  for i in $slots; do
    exec 9>"$d/$i.lock"
    if flock -n 9; then exec 8>&-; "$@" 9>&-; exit $?; fi
  done
  sleep 0.5
done
