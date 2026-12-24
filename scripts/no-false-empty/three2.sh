cd /tmp/relay-review/no-false-empty
while [ ! -e three.done ]; do sleep 2; done
taskset -c 2,3 timeout 580 node phases.mjs 8270,8269,8470 sample-regular 8 history > three-history.log 2>&1; echo done > three2.done
