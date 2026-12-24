# one pair, both builds back to back in the same lane hold; $1 = pair number
cd /tmp/relay-review/back-off
[ $(($1%2)) = 1 ] && order="base:8280 mine:8279" || order="mine:8279 base:8280"
for t in $order; do n=${t%%:*}; timeout 170 node bench-more.mjs --port ${t##*:} --account sample-heavy --runs 1 --only workout --verbose > more/$n-$1.jsonl 2> more/$n-$1.err; echo "$1 $n exit $?"; done
