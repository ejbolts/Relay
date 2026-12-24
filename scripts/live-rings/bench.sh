#!/usr/bin/env bash
# One pass at a time, base and new taking turns, six a side.
cd /tmp/relay-review/live-rings
for r in 1 2 3 4 5 6; do for t in $([[ $((r % 2)) == 0 ]] && echo "8266 8265" || echo "8265 8266"); do
python3 /home/user/Relay/measure/server/lock.py node /tmp/relay-review/b-browser/bench.mjs --port $t --account sample-heavy --runs 1 --only workout 2>&1 | sed "s/^/$t r$r /"; done; done
