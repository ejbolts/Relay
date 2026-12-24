cd /tmp/relay-review/no-false-empty
S="home:fail:all training:fail:workouts training:fail:all exercises:fail:exercises body:fail:checkins home:slow:all"
for d in 360x780 390x844 440x956; do for p in "8270 before" "8269 after"; do timeout 280 taskset -c 2,3 node media.mjs $p $d light /tmp/relay-review/media/no-false-empty $S; done; done
timeout 280 taskset -c 2,3 node media.mjs 8269 after 390x844 dark /tmp/relay-review/media/no-false-empty $S
mkdir -p sizes
for d in 320x568 344x882 375x667 402x874 412x915 690x829 384x832 393x852 466x678 669x951 1440x900 330x700 340x700 350x700 370x780 380x800 400x860 410x880 420x900 430x932; do timeout 200 taskset -c 2,3 node media.mjs 8269 after $d light sizes home:fail:all training:fail:all body:fail:checkins; done
echo done
