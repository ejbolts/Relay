cd /home/user/wt/no-false-empty/frontend; taskset -c 2,3 npx tsc -b > /tmp/relay-review/no-false-empty/tsc.log 2>&1; echo "tsc $?" >> /tmp/relay-review/no-false-empty/tsc.log
