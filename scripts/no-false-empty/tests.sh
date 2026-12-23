#!/bin/bash
# tests.sh <log> files...
log=/tmp/relay-review/no-false-empty/$1; shift
cd /home/user/wt/no-false-empty/frontend
timeout 3000 taskset -c 1,2,3 npx vitest run "$@" --maxWorkers=2 --testTimeout=60000 --hookTimeout=60000 > $log 2>&1; echo "exit $?" >> $log
