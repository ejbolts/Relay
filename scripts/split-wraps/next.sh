cd /tmp/relay-review/split-wraps
until grep -q done fix/card-new.log; do sleep 1; done
taskset -c 2,3 node pill-taps.mjs 8283 new 320,344,360,390,412,440 100,125,150,200 > fix/taps-new.log 2>&1
taskset -c 2,3 node fix/your-split.mjs 8283 new > fix/your-new.log 2>&1
echo done >> fix/your-new.log
