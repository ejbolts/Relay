# Off the timing lane, cores 2,3. A step stopped by a lane run of ours starts over after it.
cd /tmp/relay-review/no-false-empty
step() { local out=$1; shift; while :; do while [ -e lane.busy ]; do sleep 2; done; local cut=0
  taskset -c 2,3 timeout 600 "$@" > $out 2>&1 & local p=$!; while kill -0 $p 2>/dev/null; do [ -e lane.busy ] && { kill $p; cut=1; }; sleep 1; done; wait $p; [ $cut = 0 ] && break; done; echo "$out done" >> runner.log; }
rm -f runner.log
for a in sample-regular sample-heavy; do step tab-$a.log node tabopen.mjs 8270,8269 $a 6 1; done
for a in sample-heavy sample-regular; do step flash-$a.log node opencmp.mjs 8270,8269 $a 9 4 0 flash-$a; done
for a in sample-heavy sample-regular; do step alt-$a.log node opencmp.mjs 8269,8469 $a 9 4 0 alt-$a; done
echo "all done" >> runner.log
