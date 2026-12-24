cd /tmp/relay-review/no-false-empty
for t in history body; do taskset -c 2,3 timeout 580 node phases.mjs 8270,8269,8470 sample-regular 8 $t > three-$t.log 2>&1; done; echo done > three.done
