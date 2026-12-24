cd /tmp/relay-review/no-false-empty; rm -f settle-*.log settle.done
while ! tail -1 build-var.log | grep -q "^exit"; do sleep 2; done
for m in cold warm; do for t in body history; do taskset -c 2,3 timeout 900 node settle.mjs 8270,8269,8470 sample-regular 7 $t $m > settle-$t-$m.log 2>&1; done; done; echo done > settle.done
