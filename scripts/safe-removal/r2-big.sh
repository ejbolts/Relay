#!/bin/bash
L=/tmp/relay-review/safe-removal
$L/vt.sh $L/r2-rel2.log --testTimeout=60000 src/AppWorkoutRecovery.test.tsx src/AppTrainTogether.test.tsx src/AppLaunchPrompts.test.tsx src/AppPopupDialogs.test.tsx src/WorkoutAutoSaveSetting.test.tsx
cd /home/user/wt/safe-removal/mobile
taskset -c 2,3 npx jest --maxWorkers=2 --testTimeout=60000 'workout/(sync|workout|savedWorkouts|EditWorkoutScreen|finished)|liveMuscleSets|session/' > $L/r2-jest.log 2>&1; echo "exit $?" >> $L/r2-jest.log
