cd /tmp/relay-review/unsaved
run() { taskset -c 2,3 timeout 500 node "$@"; }
{
run note.mjs 8283 after 360x780
run note.mjs 8284 before 360x780
run note.mjs 8284 before 440x956
run note.mjs 8283 after 390x844 dark
run note.mjs 8283 after 1440x900
run note.mjs 8283 after 390x844 light sample-edge
run held.mjs 8283 390x844
run held.mjs 8284 390x844
echo ALLDONE
} > batch6.log 2>&1
