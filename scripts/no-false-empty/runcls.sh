cd /tmp/relay-review/no-false-empty
timeout 600 taskset -c 2,3 node cls.mjs 8270,8269 sample-regular 2 80 history > cls-regular.log 2>&1
timeout 600 taskset -c 2,3 node cls.mjs 8270,8269 sample-heavy 2 80 history > cls-heavy.log 2>&1
timeout 600 taskset -c 2,3 node cls.mjs 8270,8269 sample-regular 1 80 body > cls-body.log 2>&1
echo done >> cls-body.log
