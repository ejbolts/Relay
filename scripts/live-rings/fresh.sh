#!/usr/bin/env bash
# Both servers again, on a clean copy of the sample data.
cd /tmp/relay-review/live-rings
T=/home/user/Relay/docs/reviews/2026-12-24-app-review/tools
for p in 8265 8266; do [[ -f srv$p.pid ]] && kill "$(cat srv$p.pid)" 2>/dev/null; done; sleep 3
nohup taskset -c 1,2,3 $T/serve.sh 8265 /home/user/relay-base > srv8265.log 2>&1 & echo $! > srv8265.pid
nohup taskset -c 1,2,3 $T/serve.sh 8266 /home/user/wt/live-rings > srv8266.log 2>&1 & echo $! > srv8266.pid
for p in 8265 8266; do for i in $(seq 90); do [[ $(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:$p/) == 200 ]] && break; sleep 1; done; echo "$p up"; done
