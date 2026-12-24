#!/usr/bin/env bash
# The rest of the turns: base and new back to back in one turn of the timing lane.
cd /tmp/relay-review/live-rings
B='node /tmp/relay-review/b-browser/bench.mjs --account sample-heavy --runs 1 --only workout --port'
one() { python3 /home/user/Relay/measure/server/lock.py bash -c "$1" >> bench.log 2>&1; }
one "$B 8265 2>&1 | sed 's/^/8265 r4 /'"
one "$B 8265 2>&1 | sed 's/^/8265 r5 /'; $B 8266 2>&1 | sed 's/^/8266 r5 /'"
one "$B 8266 2>&1 | sed 's/^/8266 r6 /'; $B 8265 2>&1 | sed 's/^/8265 r6 /'"
one "$B 8265 2>&1 | sed 's/^/8265 r7 /'; $B 8266 2>&1 | sed 's/^/8266 r7 /'"
