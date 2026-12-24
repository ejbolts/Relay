cd /tmp/relay-review/unsaved
W="taskset -c 2,3 timeout 1500 node /home/user/Relay/docs/reviews/2026-12-24-app-review/tools/wrap-check.mjs --port 8284 --jobs 1 --accounts sample-edge,sample-regular --widths 320,344,360,390,412,440 --baseline /tmp/relay-review/a-wrap/baseline.json"
{ rm -rf wrap-settings; $W --screens settings --out /tmp/relay-review/unsaved/wrap-settings
taskset -c 2,3 node break.mjs
taskset -c 2,3 node share-sizes.mjs 8284 sample-regular light; taskset -c 2,3 node share-sizes.mjs 8284 sample-edge dark
for d in 360x780 390x844 440x956; do taskset -c 2,3 node sharing.mjs 8284 after $d; done
taskset -c 2,3 node drive.mjs 8284 after 390x844; taskset -c 2,3 node note.mjs 8284 after 390x844
echo ALLDONE; } > batch9.log 2>&1
