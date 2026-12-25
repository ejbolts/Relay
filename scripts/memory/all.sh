#!/bin/bash
# all.sh <port> <name>: each walk in an app of its own, workouts last
cd /tmp/claude-0/s/788045084581/scratchpad/mem2; port=$1; name=$2
while read -r walk every list; do EVERY=$every bash /tmp/relay-review/heavy.sh node walk.mjs $port $name-$walk 1 $list > $name-$walk.log 2>&1 < /dev/null; echo "$walk $name $(tail -1 $name-$walk.log | cut -c1-160)"; done <<'W'
alt 10 alt*31
hide 7 hide*21
day 4 day*13
mix 4 mix*13
W
