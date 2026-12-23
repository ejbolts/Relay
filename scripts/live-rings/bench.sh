#!/usr/bin/env bash
cd /tmp/relay-review/live-rings
for r in 1 2 3; do for t in $([[ $r == 2 ]] && echo "8266 8265" || echo "8265 8266"); do
python3 /home/user/Relay/measure/server/lock.py node /tmp/relay-review/b-browser/bench.mjs --port $t --account sample-heavy --runs 3 --only workout | sed "s/^/$t r$r /"; done; done
