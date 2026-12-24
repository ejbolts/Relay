cd /tmp/relay-review/split-wraps/bars
until grep -q "workbox-" build2.log; do sleep 3; done; sleep 12
bash go.sh > go.log 2>&1
timeout 1700 taskset -c 2,3 node /home/user/Relay/docs/reviews/2026-12-24-app-review/tools/wrap-check.mjs --port 8283 --jobs 1 --accounts sample-edge,sample-regular --screens split --touch --widths 320,344,360,390,412,440 --baseline /tmp/relay-review/a-wrap/baseline.json --out /tmp/relay-review/split-wraps/bars/wrap-new > wrap-new.log 2>&1
echo WRAP DONE
