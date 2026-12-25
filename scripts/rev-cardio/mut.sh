cd /tmp/relay-review/rev-cardio/mut/frontend; export RELAY_SLOTS=4
cp /home/user/wt/editing-cardio-shows-cardio/frontend/src/WorkoutLoggerScreen.tsx src/; sed -i "s/useState(() => Boolean(initialWorkout) \&\& isCardioOnly(movements))\[0\] \&\& !readOnly/false/" src/WorkoutLoggerScreen.tsx
echo M1; /tmp/relay-review/heavy.sh npx vitest run --maxWorkers=1 src/AppCardioEditing.test.tsx 2>&1 | grep -E "FAIL|Tests" | sort -u | cut -c1-160
cp /home/user/wt/editing-cardio-shows-cardio/frontend/src/WorkoutLoggerScreen.tsx src/; sed -i "s/^    setLengthFollowsCardio(false);$//" src/WorkoutLoggerScreen.tsx; diff /home/user/wt/editing-cardio-shows-cardio/frontend/src/WorkoutLoggerScreen.tsx src/WorkoutLoggerScreen.tsx | head -3
echo M3; /tmp/relay-review/heavy.sh npx vitest run --maxWorkers=1 src/AppCardioEditing.test.tsx src/AppWorkoutRecovery.test.tsx 2>&1 | grep -E "FAIL|Tests" | sort -u | cut -c1-160
cp /home/user/wt/editing-cardio-shows-cardio/frontend/src/WorkoutLoggerScreen.tsx src/; echo CLEAN; /tmp/relay-review/heavy.sh npx vitest run --maxWorkers=1 src/AppWorkoutRecovery.test.tsx 2>&1 | grep -E "FAIL|Tests" | sort -u | cut -c1-160
echo DONE
