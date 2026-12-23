#!/bin/bash
cd /home/user/wt/no-false-empty/frontend
timeout 1200 taskset -c 1,2,3 sh -c 'npx vite build && node scripts/precompress-assets.mjs' > /tmp/relay-review/no-false-empty/build.log 2>&1; echo "exit $?" >> /tmp/relay-review/no-false-empty/build.log; tail -1 /tmp/relay-review/no-false-empty/build.log
