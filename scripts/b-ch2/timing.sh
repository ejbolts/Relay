#!/usr/bin/env bash
# bench.mjs, one pass at a time, base and prototype in turn, each pass through the timing lane.
cd /tmp/relay-review/b-ch2
for round in 1 2 3 4 5 6; do for port in 8283 8284; do
  timeout 400 python3 /home/user/Relay/measure/server/lock.py node /tmp/relay-review/b-browser/bench.mjs --port $port --account sample-heavy --runs 1 --only workout > tim/$port-$round.log 2>&1
done; done; echo done > timing.done
