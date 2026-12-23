#!/bin/bash
# serve.sh port folder: (re)starts one of my own servers
cd /tmp/relay-review/picker; [ -f srv$1.pid ] && kill $(cat srv$1.pid) 2>/dev/null; sleep 1.5
setsid taskset -c 1,2,3 /home/user/Relay/docs/reviews/2026-12-24-app-review/tools/serve.sh $1 $2 > srv$1.log 2>&1 &
echo $! > srv$1.pid
for i in $(seq 200); do curl -s -o /dev/null http://127.0.0.1:$1/ && break; sleep 0.5; done; curl -s http://127.0.0.1:$1/ | grep -o 'assets/index-[^"]*' | head -1
