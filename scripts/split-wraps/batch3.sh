cd /tmp/relay-review/split-wraps
T=/home/user/Relay/docs/reviews/2026-12-24-app-review/tools
run() { taskset -c 1,2,3 timeout 500 node "$@"; }
{
run media.mjs 8283 after 360x780 sample-edge
run media.mjs 8284 before 360x780 sample-edge
for d in 390x844 440x956; do run media.mjs 8283 after $d sample-edge; run media.mjs 8284 before $d sample-edge; done
for d in 360x780 390x844 440x956; do run media.mjs 8283 after $d sample-regular; run media.mjs 8284 before $d sample-regular; done
run media.mjs 8283 after 390x844 sample-regular dark
run media.mjs 8283 after 320x568 sample-edge
run media.mjs 8283 after 1440x900 sample-regular
echo MEDIADONE
} > batch3.log 2>&1
W="taskset -c 1,2,3 timeout 1500 node $T/wrap-check.mjs --port 8283 --jobs 1 --widths 320,344,360,390,412,440 --baseline /tmp/relay-review/a-wrap/baseline.json"
$W --accounts sample-edge,sample-regular --screens split --touch --out w-split2 > w-split2.log 2>&1
$W --accounts sample-edge,sample-regular --screens settings --out w-settings2 > w-settings2.log 2>&1
$W --accounts sample-edge,sample-regular --screens settings-popups,exercise --out w-popups2 > w-popups2.log 2>&1
echo ALLDONE >> batch3.log
