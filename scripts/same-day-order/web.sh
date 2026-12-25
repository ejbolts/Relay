#!/bin/bash
cd /home/user/wt/same-day-order/frontend; O=/tmp/relay-review/same-day-order; H=/tmp/relay-review/heavy.sh; export RELAY_SLOTS=4
$H npx vitest run --maxWorkers=2 src/workoutOrder.test.ts src/pendingWorkoutPreview.test.ts src/WorkoutBrowser.test.tsx src/progressChart.test.ts src/exerciseHistory.test.ts src/finishSummary.test.ts src/trainingSummary.test.ts src/workoutCache.test.ts src/workoutHistory.test.ts src/workoutSets.test.ts src/workoutTypeSwap.test.ts src/setupGuideSteps.test.ts src/releaseMetadata.test.ts >$O/vt2.txt 2>&1; echo "exit $?" >>$O/vt2.txt
$H npx tsc -b >$O/tsc.txt 2>&1; echo "exit $?" >>$O/tsc.txt
$H npm run build >$O/build.txt 2>&1; echo "exit $?" >>$O/build.txt
