# One turn in the timing lane: a single pass on each build, order given.
cd /tmp/relay-review/b-browser; O=/tmp/relay-review/safe-removal/bench1; n=$1; shift
for p in "$@"; do timeout 200 node bench.mjs --port $p --account sample-heavy --runs 1 --only workout > $O/$n-$p.log 2>&1; echo "end $(date -u +%FT%T) load $(cut -d' ' -f1 /proc/loadavg)" >> $O/$n-$p.log; done
