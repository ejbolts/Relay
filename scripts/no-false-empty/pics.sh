cd /tmp/relay-review/no-false-empty; O=pics; m() { timeout 240 taskset -c 2,3 node media.mjs "$@"; }
for d in 360x780 390x844 440x956; do
 m 8470 after $d light $O home:fail:all training:fail:all
 m 8270 before $d light $O home:fail:all training:fail:all training:fail:workouts
 m 8269 after $d light $O training:fail:workouts
done
m 8470 after 390x844 dark $O home:fail:all training:fail:all
m 8269 after 390x844 dark $O training:fail:workouts
echo done
