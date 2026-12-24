#!/bin/bash
L=/tmp/relay-review/safe-removal
cd /home/user/wt/safe-removal/mobile
taskset -c 2,3 npm run typecheck > $L/m-tsc.log 2>&1; echo "exit $?" >> $L/m-tsc.log
taskset -c 2,3 npx jest --maxWorkers=2 --testTimeout=60000 'workout|train' > $L/m-jest.log 2>&1; echo "exit $?" >> $L/m-jest.log
