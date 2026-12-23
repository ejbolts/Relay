cd /home/user/wt/back-off/frontend
taskset -c 2,3 npx vitest run src/AppRepTarget.test.tsx src/AppExerciseSwap.test.tsx src/AppMachinePhotos.test.tsx src/AppWorkoutRecovery.test.tsx src/AppWorkoutConflict.test.tsx src/AppExtraReps.test.tsx src/backOffSets.test.ts src/workoutSets.test.ts src/workoutFinish.test.ts src/workoutDraft.test.ts src/activeWorkoutSync.test.ts src/activeWorkoutSynchronizer.test.ts src/workoutEditChanges.test.ts src/liveMuscleSets.test.ts src/trainTogether.test.ts src/release.test.ts src/releaseNotes.test.ts > /tmp/relay-review/back-off/vitest-3.log 2>&1
echo "vitest $?" >> /tmp/relay-review/back-off/vitest-3.log
cd ../mobile
taskset -c 2,3 npx jest -w 2 --testTimeout 60000 src/features/workout > /tmp/relay-review/back-off/jest2.log 2>&1
echo "jest $?" >> /tmp/relay-review/back-off/jest2.log
taskset -c 2,3 npm run typecheck > /tmp/relay-review/back-off/mtsc.log 2>&1
echo "typecheck $?" >> /tmp/relay-review/back-off/mtsc.log
taskset -c 2,3 npx eslint src/features/workout/swapMachineSetup.ts src/features/workout/swapMachine.test.tsx src/features/workout/loggerState.test.ts > /tmp/relay-review/back-off/mlint.log 2>&1
echo "lint $?" >> /tmp/relay-review/back-off/mlint.log
