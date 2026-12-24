cd /tmp/relay-review/no-false-empty
for a in "hang:all 0 Home" "fail:all 0 Home" "hang:exercises 0 Exercises" "fail:checkins 0 Body" "fail:dashboard 0 Training" "offline:all 0 Home"; do timeout 150 taskset -c 2,3 node retry.mjs 8269 sample-regular $a; done > retry.log 2>&1; echo done >> retry.log
