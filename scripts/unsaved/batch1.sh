cd /tmp/relay-review/unsaved
run() { taskset -c 1,2,3 timeout 420 node "$@"; }
{
for d in 390x844 360x780 440x956; do run sharing.mjs 8284 before $d; run sharing.mjs 8283 after $d; done
for d in 360x780 440x956; do run drive.mjs 8283 after $d; done
for d in 360x780 440x956; do run drive.mjs 8284 before $d; done
run sharing.mjs 8283 after 390x844 sample-regular dark
run drive.mjs 8283 after 390x844 sample-edge dark
run drive.mjs 8283 after 390x844 sample-regular dark
echo ALLDONE
} > batch1.log 2>&1
