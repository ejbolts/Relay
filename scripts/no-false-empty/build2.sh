#!/bin/bash
# Builds beside the served files and swaps them in at the end, so a run in progress is never cut.
cd /home/user/wt/no-false-empty/frontend; log=/tmp/relay-review/no-false-empty/build.log; new=/tmp/relay-review/no-false-empty/dist-new
rm -rf $new
timeout 1200 taskset -c 2,3 npx vite build --outDir $new --emptyOutDir > $log 2>&1 && mv dist /tmp/relay-review/no-false-empty/dist-old-$(date +%H%M) && mv $new dist && timeout 600 taskset -c 2,3 node scripts/precompress-assets.mjs >> $log 2>&1
echo "exit $?" >> $log
