cd /tmp/relay-review/split-wraps
until grep -q done fix/your-new.log 2>/dev/null; do sleep 1; done
taskset -c 2,3 node card.mjs 8283 edge 320,360,390 100,125 sample-edge > fix/card-edge.log 2>&1
SHOT=dark taskset -c 2,3 node types.mjs 8283 fixed > fix/types.log 2>&1
echo done >> fix/types.log
