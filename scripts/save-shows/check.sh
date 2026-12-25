#!/bin/bash
# check.sh <test files…>: typecheck, the named tests, then a build of the branch.
export RELAY_SLOTS=4; O=/tmp/relay-review/save-shows; cd /home/user/wt/save-shows/frontend; rm -f $O/tsc.log $O/vitest.log $O/build.log
/tmp/relay-review/heavy.sh npx tsc -b > $O/tsc.log 2>&1; echo "tsc $?" >> $O/tsc.log
/tmp/relay-review/heavy.sh npx vitest run --maxWorkers=2 "$@" > $O/vitest.log 2>&1; echo "vitest $?" >> $O/vitest.log
[ -n "$NOBUILD" ] || { /tmp/relay-review/heavy.sh npm run build > $O/build.log 2>&1; echo "build $?" >> $O/build.log; }
