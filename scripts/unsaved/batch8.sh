cd /tmp/relay-review/unsaved; rm -rf wrap-base-split wrap-base-settings
W="taskset -c 2,3 timeout 1500 node /home/user/Relay/docs/reviews/2026-12-24-app-review/tools/wrap-check.mjs --port 8283 --jobs 1 --accounts sample-edge,sample-regular --widths 320,344,360,390,412,440 --baseline /tmp/relay-review/a-wrap/baseline.json"
{ $W --screens split --out /tmp/relay-review/unsaved/wrap-base-split; $W --screens settings --out /tmp/relay-review/unsaved/wrap-base-settings; echo ALLDONE; } > batch8.log 2>&1
