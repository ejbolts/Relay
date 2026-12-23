O=/tmp/relay-review/safe-removal
cd /home/user/wt/safe-removal/frontend
taskset -c 2,3 npx tsc -b > $O/tsc.log 2>&1; echo "tsc exit $?" >> $O/tsc.log
taskset -c 2,3 timeout 3000 npx vitest run --testTimeout=180000 --maxWorkers=2 src/movementChanges.test.ts src/workoutSupersets.test.ts src/workoutTypeSwap.test.ts src/workoutMovements.test.ts src/trainTogether.test.ts src/workoutFinish.test.ts src/AppExerciseSwap.test.tsx src/AppWorkoutRecovery.test.tsx src/AppPastWorkoutEditing.test.tsx src/AppWorkoutControls.test.tsx src/AppSheets.test.tsx src/AppTrainTogether.test.tsx src/AppTipTargets.test.tsx src/AppMachinePhotos.test.tsx src/AppFinishSummary.test.tsx src/TrainTogetherLive.test.tsx > $O/vitest3.log 2>&1; echo "vitest exit $?" >> $O/vitest3.log
