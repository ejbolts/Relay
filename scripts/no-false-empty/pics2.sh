cd /tmp/relay-review/no-false-empty; while pgrep -f "bash pics.sh" >/dev/null; do sleep 3; done
for d in 360x780 390x844 440x956; do timeout 300 taskset -c 2,3 node media.mjs 8470 after $d light pics training:fail:workouts body:fail:checkins exercises:fail:exercises; done
timeout 300 taskset -c 2,3 node media.mjs 8470 after 390x844 dark pics training:fail:workouts body:fail:checkins exercises:fail:exercises; echo done2
