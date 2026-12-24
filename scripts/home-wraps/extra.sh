#!/bin/bash
T=/home/user/Relay/docs/reviews/2026-12-24-app-review/tools; O=/tmp/relay-review/home-wraps/wrap
while ! grep -q ALL $O/done-$2.log; do sleep 5; done
run() { d=$2-$3-$4; timeout 900 taskset -c 2,3 node $T/wrap-check.mjs --port $1 --jobs 1 --no-crops --out $O/$d --accounts sample-$4 --screens $5 --widths $6 > $O/$d.log 2>&1; echo "$d exit $? $(date +%T)" >> $O/done-$2.log; }
run $1 $2 home2 regular home 320,344,360,390,412,440,466
run $1 $2 profiles regular profile,friend-profile 320,344,360,390,412,440,466
run $1 $2 wide regular home,sessions,feed,blocks 690x829
echo EXTRA >> $O/done-$2.log
