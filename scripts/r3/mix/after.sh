#!/usr/bin/env bash
# The checks to run again on the present build once browser.sh is through.
O=/tmp/relay-review/r3/mix; P=/tmp/relay-review/preview; F=/tmp/relay-review/r3/when-free.sh
until grep -q "^all done" $O/browser.out; do sleep 5; done
run() { local name=$1; shift; echo "== $name $(date -u +%H:%M)"; timeout 1500 $F node "$@" > $O/browser-$name.log 2>&1; echo "exit $?"; grep -vE "^    debug|^ +(POST|GET|PUT|PATCH|DELETE) |refused" $O/browser-$name.log | cut -c1-260; }
run workout-edge $P/workout.mjs edge running
run workout-new $P/workout.mjs new empty
run workout-regular $P/workout.mjs regular next
run blocked $P/framed.mjs blocked
run framed-small $P/framed.mjs 360x780
echo "all done"
