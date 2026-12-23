cd /tmp/relay-review/unsaved
run() { taskset -c 1,2,3 timeout 500 node "$@"; }
{
run sharing.mjs 8283 after 440x956
run drive.mjs 8283 after 440x956
run drive.mjs 8284 before 360x780
run drive.mjs 8284 before 440x956
run drive.mjs 8283 after 390x844 sample-edge dark
run drive.mjs 8283 after 1440x900
echo ALLDONE
} > batch2.log 2>&1
