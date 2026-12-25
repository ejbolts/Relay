#!/usr/bin/env bash
# Rehearsal of the final comparison: develop against all open pull requests together.
set -u
o=/tmp/relay-review/r3/final-speed-2
cd /home/user/wt/preview/frontend && taskset -c 2,3 npm run build > $o.build.log 2>&1 || { echo "build failed" > $o.state; exit 1; }
echo "built $(git rev-parse --short HEAD) $(date -u +%T)" > $o.state
rm -f $o.jsonl $o.jsonl.log
cd /home/user/Relay && ROUNDS=3 PORT=8371 SUITES="server first-poor first-4g back-poor back-4g tabs" measure/compare.sh $o.jsonl before=/home/user/relay-base after=/home/user/wt/preview
echo "done $(date -u +%T)" >> $o.state
