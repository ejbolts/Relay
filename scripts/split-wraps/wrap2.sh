cd /tmp/relay-review/split-wraps
until grep -q TOPDONE fix/media.log; do sleep 1; done
until grep -q ALLDONE fix/media.log; do sleep 1; done
bash /tmp/claude-0/s/417721185367/scratchpad/restart83.sh
taskset -c 2,3 node /home/user/Relay/docs/reviews/2026-12-24-app-review/tools/wrap-check.mjs --port 8283 --jobs 1 --accounts sample-edge,sample-regular --screens split --touch --widths 320,344,360,390,412,440 --baseline /tmp/relay-review/a-wrap/baseline.json --out /tmp/relay-review/split-wraps/w13-after-split > fix/wrap13.log 2>&1
echo done >> fix/wrap13.log
