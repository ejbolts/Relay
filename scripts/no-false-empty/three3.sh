cd /tmp/relay-review/no-false-empty
for t in body history; do taskset -c 2,3 timeout 580 node phases.mjs 8270,8269,8470 sample-regular 8 $t > parent-$t.log 2>&1; echo $t >> three3.done; done
