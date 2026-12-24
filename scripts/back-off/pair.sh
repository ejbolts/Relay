# one pair, both builds back to back in the same lane hold; $1 = pair number
cd /tmp/relay-review/back-off
[ $(($1%2)) = 1 ] && order="base:8279 mine:8280" || order="mine:8280 base:8279"
for t in $order; do n=${t%%:*}; timeout 100 node bench-ticks.mjs --port ${t##*:} --account sample-heavy --runs 1 --only workout > pairs/$n-$1.jsonl 2> pairs/$n-$1.err; echo "$1 $n exit $?"; done
