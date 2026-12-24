cd /tmp/relay-review/split-wraps
T=/home/user/Relay/docs/reviews/2026-12-24-app-review/tools
{
taskset -c 2,3 timeout 900 node sweep.mjs 8283 after sample-edge
taskset -c 2,3 timeout 900 node sweep.mjs 8284 before sample-edge
echo SWEPT1
taskset -c 2,3 timeout 900 node sweep.mjs 8283 after sample-regular dark
taskset -c 2,3 timeout 900 node sweep.mjs 8284 before sample-regular dark
echo ALLDONE
} > batch10.log 2>&1
