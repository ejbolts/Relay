cd /tmp/relay-review/no-false-empty
timeout 200 taskset -c 2,3 node sweep.mjs 8269 sample-edge fail:all,fail:workouts,hang:all > sw-mine-edge.log 2>&1
timeout 200 taskset -c 2,3 node sweep.mjs 8269 sample-new fail:all,fail:dashboard,hang:records > sw-mine-new.log 2>&1
timeout 200 taskset -c 2,3 node sweep.mjs 8269 sample-regular offline:all,fail:all,hang:all 1 > sw-mine-warm3.log 2>&1
timeout 200 taskset -c 2,3 node sweep.mjs 8269 sample-regular fail:records,fail:checkins,fail:exercises > sw-mine-final.log 2>&1
echo done > runlast.done
