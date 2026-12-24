cd /tmp/relay-review/b-browser
for i in 1 2 3 4 5 6 7 8 9 10; do
[ $((i%2)) = 1 ] && order="base:8279 mine:8280" || order="mine:8280 base:8279"
for t in $order; do n=${t%%:*}; s=$(date +%s); python3 /home/user/Relay/measure/server/lock.py node bench.mjs --port ${t##*:} --account sample-heavy --runs 1 --only workout > /tmp/relay-review/back-off/b1/$n-$i.jsonl 2> /tmp/relay-review/back-off/b1/$n-$i.err; echo "$i $n exit $? $(( $(date +%s)-s )) s $(head -1 /tmp/relay-review/back-off/b1/$n-$i.err)"; done; done
