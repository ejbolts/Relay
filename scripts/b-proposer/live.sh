cd /tmp/relay-review/b-browser
O=/tmp/relay-review/b-proposer
L="python3 /home/user/Relay/measure/server/lock.py node bench.mjs"
for r in 1 2 3; do for p in 8221 8224; do timeout 900 $L --port $p --account sample-heavy --runs 3 --only workout > $O/live-$p-$r.log 2>&1; done; done
for p in 8221 8224; do timeout 600 $L --port $p --account sample-heavy --runs 3 --only idle > $O/idle-$p.log 2>&1; done
