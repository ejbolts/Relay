cd /home/user/wt/split-wraps/frontend
while pgrep -f "finishing-touches/frontend/node_modules/.bin/vitest" >/dev/null; do sleep 3; done
taskset -c 2,3 npx vitest run --maxWorkers=2 --testTimeout=60000 src/RoutinePanel.test.tsx src/SplitVolumeChart.test.tsx src/TrainingSplitEditor.test.tsx src/WorkoutTypeExercisesEditor.test.tsx src/appStyles.test.ts src/screenStyles.test.ts $(ls src/*elease*.test.ts* | tr '\n' ' ') > /tmp/relay-review/split-wraps/bars/vitest.log 2>&1
taskset -c 2,3 npx vitest run --maxWorkers=1 --testTimeout=60000 src/WorkoutReactionPeople.test.tsx > /tmp/relay-review/split-wraps/bars/vitest-emoji.log 2>&1
echo TESTS DONE
