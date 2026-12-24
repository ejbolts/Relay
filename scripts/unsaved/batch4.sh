cd /tmp/relay-review/unsaved
run() { taskset -c 2,3 timeout 500 node "$@"; }
{
for d in 390x844 360x780 440x956; do run note.mjs 8283 after $d; done
for d in 360x780 440x956; do run note.mjs 8284 before $d; done
for d in 360x780 390x844 440x956; do run drive.mjs 8284 before $d; run drive.mjs 8283 after $d; run sharing.mjs 8284 before $d; run sharing.mjs 8283 after $d; done
run note.mjs 8283 after 390x844 dark
run drive.mjs 8283 after 390x844 sample-regular dark
run drive.mjs 8283 after 390x844 sample-edge dark
run drive.mjs 8283 after 1440x900
run note.mjs 8283 after 1440x900
run sharing.mjs 8283 after 1440x900
echo ALLDONE
} > batch4.log 2>&1
