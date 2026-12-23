#!/usr/bin/env bash
# shot.sh <root> <before|after> <device> [dark]: a fresh server of <root> on 8685 and one run of check.mjs.
# Refuses to run against anything but its own server.
cd /tmp/relay-review/faster-awards; port=8685; log="check-$2-$3${4:+-$4}.log"; mine() { pgrep -f "uvicorn app.main:app .*--port $port "; }
for i in $(seq 60); do mine > /dev/null || break; sleep 1; done
mine > /dev/null && { echo "port busy" > "$log"; exit 1; }
taskset -c 1,2,3 /home/user/Relay/docs/reviews/2026-12-24-app-review/tools/serve.sh $port "$1" > "serve-$port.log" 2>&1 & pid=$!
until curl -s -o /dev/null "http://127.0.0.1:$port/api/health"; do sleep 1; done
cwd=$(readlink /proc/$(mine)/cwd)
[ "$cwd" = "$1" ] && ! grep -q "in use" "serve-$port.log" || { echo "not my server: $cwd" > "$log"; kill $pid; exit 1; }
echo "server cwd $cwd" > "$log"
timeout 500 taskset -c 1,2,3 node check.mjs $port "$2" "$3" $4 >> "$log" 2>&1; echo "exit $?" >> "$log"; kill $pid; wait $pid 2>/dev/null
