cd /tmp/relay-review/unsaved
while pgrep -f "bash batch4.sh" > /dev/null; do sleep 3; done
run() { taskset -c 2,3 timeout 500 node "$@"; }
{
run note.mjs 8283 after 360x780
run note.mjs 8284 before 360x780
run note.mjs 8284 before 440x956
echo ALLDONE
} > batch5.log 2>&1
