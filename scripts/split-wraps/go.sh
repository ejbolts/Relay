S=/tmp/claude-0/s/417721185367/scratchpad; P=$(cat $S/s8283.pid); case "$(ps -o args= -p $P)" in *"serve.sh 8283 /home/user/wt/split-wraps"*) kill $P;; *) echo "not mine $P";; esac; sleep 3
(setsid nohup bash /home/user/Relay/docs/reviews/2026-12-24-app-review/tools/serve.sh 8283 /home/user/wt/split-wraps > $S/s8283g.log 2>&1 &); sleep 3; pgrep -f "serve.sh 8283 /home/user/wt/split-wraps" | head -1 > $S/s8283.pid; for i in $(seq 90); do curl -sf -o /dev/null http://127.0.0.1:8283/ && break; sleep 1; done
cd /tmp/relay-review/split-wraps/bars; W=320,344,360,390,440
timeout 200 taskset -c 2,3 node head.mjs 8283 new
timeout 200 taskset -c 2,3 node stress.mjs 8283 new
timeout 200 taskset -c 2,3 node bars.mjs 8283 new sample-regular light 100 $W "" 1
timeout 200 taskset -c 2,3 node bars.mjs 8283 new sample-heavy dark 100 $W
timeout 200 taskset -c 2,3 node bars.mjs 8283 new sample-edge light 100 $W
for a in sample-regular sample-heavy sample-edge; do timeout 200 taskset -c 2,3 node bars.mjs 8283 new $a dark 200 $W "" 1; done
for x in "320x568 light" "360x780 light" "390x844 light" "390x844 dark" "440x956 light"; do set -- $x; timeout 200 taskset -c 2,3 node ../media-top.mjs 8283 after $1 sample-regular $2; done
echo ALL DONE
