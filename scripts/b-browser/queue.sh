#!/bin/bash
# Timing runs one section at a time, so other agents get their turn between them.
cd /tmp/relay-review/b-browser
L="python3 /home/user/Relay/measure/server/lock.py node bench.mjs --port 8121"
for a in sample-regular sample-heavy; do
  for s in workout screens finish scroll idle; do
    [ $s = finish ] && r=3 || r=5
    timeout 1500 $L --account $a --runs $r --only $s > res-$a-$s.log 2>&1
  done
done
timeout 1500 $L --account sample-regular --runs 5 --only open,tabs > res-sample-regular-open.log 2>&1
timeout 1500 $L --account sample-heavy --runs 5 --cpu 6 --only open,tabs > res-sample-heavy-6x.log 2>&1
timeout 1500 $L --account sample-regular --runs 5 --cpu 6 --only workout > res-sample-regular-6x.log 2>&1
timeout 1500 $L --account sample-edge --runs 5 --only open,tabs --keep-live > res-sample-edge-open.log 2>&1
timeout 1500 $L --account sample-regular --runs 5 --only idle > res-sample-regular-idle.log 2>&1
timeout 1500 $L --account sample-heavy --runs 5 --only idle > res-sample-heavy-idle.log 2>&1
