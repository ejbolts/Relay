#!/bin/bash
# wrapall.sh port tag : home-all + blocks, home + sessions + feed; same day, same tool, both builds
T=/home/user/Relay/docs/reviews/2026-12-24-app-review/tools; O=/tmp/relay-review/home-wraps/wrap; mkdir -p $O
run() { name=$1; shift; taskset -c 1,2,3 node $T/wrap-check.mjs --port $PORT --jobs 1 --out $O/$name "$@" > $O/$name.log 2>&1; echo "$name exit $?" >> $O/all.log; }
for pair in "$@"; do PORT=${pair%%:*}; N=${pair##*:}
run $N-all --accounts sample-regular --screens home-all,blocks --widths 320,344,360,390,412,440
run $N-home --accounts sample-regular,sample-edge,sample-heavy --screens home,sessions,feed --widths 320,344,360,390,412,440,466
run $N-edge --accounts sample-edge --screens home-all,blocks --widths 320,360,390,440
done
