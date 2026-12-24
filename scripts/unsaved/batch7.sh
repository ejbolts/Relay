cd /tmp/relay-review/unsaved
W="taskset -c 2,3 timeout 1500 node /home/user/Relay/docs/reviews/2026-12-24-app-review/tools/wrap-check.mjs --port 8284 --jobs 1 --accounts sample-edge,sample-regular --widths 320,344,360,390,412,440 --baseline /tmp/relay-review/a-wrap/baseline.json"
{
taskset -c 2,3 timeout 500 node look.mjs 8284 sample-regular light
taskset -c 2,3 timeout 500 node look.mjs 8284 sample-edge dark
echo LOOKED
rm -rf wrap-split wrap-settings
$W --screens split --out /tmp/relay-review/unsaved/wrap-split
$W --screens settings --out /tmp/relay-review/unsaved/wrap-settings
echo ALLDONE
} > batch7.log 2>&1
