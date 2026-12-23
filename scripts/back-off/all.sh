cd /tmp/relay-review/back-off
taskset -c 2,3 node scenario.mjs 8280 after 390x844 dark
taskset -c 2,3 node accounts.mjs 8280
