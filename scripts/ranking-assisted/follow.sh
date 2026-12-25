cd /home/user/wt/ranking-assisted/frontend
RELAY_SLOTS=4 /tmp/relay-review/heavy.sh npx vitest run --maxWorkers=2 src/progressChart.test.ts src/machineWeights.test.ts src/exerciseProgressScope.test.ts src/finishSummary.test.ts src/AppFinishSummary.test.tsx src/FinishedWorkoutPopup.test.tsx src/SetupGuide.test.tsx src/trainingSummary.test.ts src/ProgressMachineWeights.test.tsx src/ExerciseLibrary.test.tsx src/TrainingBlocks.test.tsx src/recordRule.test.ts src/relativeStrength.test.ts src/HistorySetTable.test.tsx src/LiftComparison.test.tsx src/liftComparisonDisplay.test.ts src/liftWeightDisplay.test.ts src/liftRanking.test.ts; echo "web tests exit $?"
RELAY_SLOTS=4 /tmp/relay-review/heavy.sh npm run build; echo "build exit $?"
cd ../mobile
RELAY_SLOTS=4 /tmp/relay-review/heavy.sh npm run typecheck; echo "mobile typecheck exit $?"
RELAY_SLOTS=4 /tmp/relay-review/heavy.sh npx jest --maxWorkers=2 src/features/training src/features/exercises src/features/guides src/features/workout/finishReview.test.tsx src/features/social/profile/profileStats.test.tsx; echo "mobile tests exit $?"
echo ALLDONE
