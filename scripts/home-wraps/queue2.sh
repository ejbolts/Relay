#!/bin/bash
T=/home/user/Relay/docs/reviews/2026-12-24-app-review/tools; O=/tmp/relay-review/home-wraps/wrap
run() { d=after-$1-$2; rm -rf $O/$d; timeout 900 taskset -c 2,3 node $T/wrap-check.mjs --port 8282 --jobs 1 --no-crops --out $O/$d --accounts sample-$2 --screens $3 --widths $4 > $O/$d.log 2>&1; echo "$d exit $? $(date +%T)" >> $O/done-after.log; }
run blocks regular blocks 320,344,360,390,412,440
run home2 regular home 320,344,360,390,412,440,466
run home-all edge home-all 320,360,390
for s in home sessions feed blocks home-all; do run $s heavy $s 320,360,390; done
run profiles regular profile,friend-profile 320,344,360,390,412,440,466
run wide regular home,sessions,feed,blocks 690x829
echo EXTRA >> $O/done-after.log
