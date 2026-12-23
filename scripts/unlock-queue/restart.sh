#!/usr/bin/env bash
# restart.sh <port> <checkout>: stops only the server this folder started, and starts a clean one
cd /tmp/relay-review/unlock-queue; port=$1
[[ -f serve-$port.pid ]] && kill -TERM $(cat serve-$port.pid) 2>/dev/null; sleep 2
while curl -s -o /dev/null http://127.0.0.1:$port/api/health; do sleep 1; done
setsid taskset -c 2,3 /home/user/Relay/docs/reviews/2026-12-24-app-review/tools/serve.sh $port $2 > serve-$port.log 2>&1 & echo $! > serve-$port.pid
until curl -s -o /dev/null http://127.0.0.1:$port/api/health; do sleep 1; done; echo up $port
