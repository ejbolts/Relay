#!/usr/bin/env bash
# heavy.sh <command …>: runs a heavy command (tsc, vite build, vitest, jest, pytest, a long browser script) once one of
# four places is free, so that the machine is not asked for 60 things at once. Waits in line, then behaves like the command.
while :; do
  for i in 1 2 3 4; do
    exec 9>"/tmp/relay-review/heavy/$i.lock"
    if flock -n 9; then "$@" 9>&-; exit $?; fi
  done
  sleep 2
done
