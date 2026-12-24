#!/bin/bash
# queue.sh port tag : one small run after another; results in wrap/<tag>-<screen>-<account>
T=/home/user/Relay/docs/reviews/2026-12-24-app-review/tools; O=/tmp/relay-review/home-wraps/wrap
run() { d=$2-$3-$4; timeout 900 taskset -c 2,3 node $T/wrap-check.mjs --port $1 --jobs 1 --no-crops --out $O/$d --accounts sample-$4 --screens $3 --widths $5 > $O/$d.log 2>&1; echo "$d exit $? $(date +%T)" >> $O/done-$2.log; }
W=320,344,360,390,412,440
run $1 $2 home regular $W; run $1 $2 sessions regular $W; run $1 $2 feed regular $W; run $1 $2 blocks regular $W; run $1 $2 home-all regular $W
for a in edge heavy; do for s in home sessions feed blocks home-all; do run $1 $2 $s $a 320,360,390; done; done
echo ALL >> $O/done-$2.log
