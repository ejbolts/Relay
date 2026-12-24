cd /tmp/relay-review/split-wraps
S=/tmp/claude-0/s/417721185367/scratchpad
until grep -q done fix/types.log 2>/dev/null; do sleep 1; done
taskset -c 2,3 node fix/your-split.mjs 8283 new > fix/your-new2.log 2>&1; echo done >> fix/your-new2.log
bash $S/restart83.sh
W=/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/wrap-check.mjs
for sc in split settings; do
taskset -c 2,3 node $W --port 8283 --jobs 1 --accounts sample-edge,sample-regular --screens $sc --touch --widths 320,344,360,390,412,440 --baseline /tmp/relay-review/a-wrap/baseline.json --out /tmp/relay-review/split-wraps/w12-after-$sc > fix/wrap-$sc.log 2>&1; echo "exit $?" >> fix/wrap-$sc.log
done
echo done > fix/wrap.done
