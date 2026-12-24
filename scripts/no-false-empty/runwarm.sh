cd /tmp/relay-review/no-false-empty
timeout 200 taskset -c 2,3 node sweep.mjs 8269 sample-regular fail:all,hang:all,fail:workouts 1 > sw-mine-warm2.log 2>&1
timeout 200 taskset -c 2,3 node sweep.mjs 8270 sample-regular fail:records,fail:checkins,fail:exercises,fail:all > sw-base-fail2.log 2>&1
timeout 200 taskset -c 2,3 node sweep.mjs 8270 sample-regular hang:workouts,hang:records,hang:all > sw-base-hang.log 2>&1
timeout 200 taskset -c 2,3 node sweep.mjs 8269 sample-heavy fail:all,fail:dashboard,hang:all > sw-mine-heavy.log 2>&1
echo done > runwarm.done
