cd /tmp/relay-review/split-wraps
S=/tmp/claude-0/s/417721185367/scratchpad
bash $S/restart83.sh; bash $S/restart84.sh
for x in "8283 after" "8284 before"; do set -- $x
taskset -c 2,3 node tools/wrap-check.mjs --port $1 --jobs 1 --accounts sample-edge,sample-regular --screens split --touch --widths 320,344,360,390,412,440 --baseline /tmp/relay-review/a-wrap/baseline.json --out /tmp/relay-review/split-wraps/w15-$2-split > fix/wrap15-$2.log 2>&1; echo "exit $?" >> fix/wrap15-$2.log
done
echo done > fix/wrap15.done
