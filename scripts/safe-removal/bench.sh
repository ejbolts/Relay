cd /tmp/relay-review/b-browser
i=0; for p in 8277 8278 8278 8277 8277 8278; do i=$((i+1)); timeout 900 python3 /home/user/Relay/measure/server/lock.py node bench.mjs --port $p --account sample-heavy --runs 5 --only workout > /tmp/relay-review/safe-removal/bench-$i-$p.log 2>&1; done
echo done > /tmp/relay-review/safe-removal/bench.done
