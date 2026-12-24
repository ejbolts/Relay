#!/bin/bash
# vt17.sh <log> <vitest args...>
log=$1; shift
cd /home/user/wt/finish-other-device/frontend && taskset -c 2,3 npx vitest run --maxWorkers=2 "$@" > "$log" 2>&1; echo "exit $?" >> "$log"
