cd /tmp/relay-review/no-false-empty
timeout 240 taskset -c 2,3 node newacct.mjs 8270 sample-newd > new-8270.log 2>&1 &
timeout 240 taskset -c 2,3 node newacct.mjs 8269 sample-newd > new-8269.log 2>&1 &
wait; python3 newcmp.py > newcmp.log 2>&1
