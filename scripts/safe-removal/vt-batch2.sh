#!/bin/bash
# One vitest process at a time (two workers), time limit raised for this busy machine only.
L=/tmp/relay-review/safe-removal
$L/vt.sh $L/vtS.log --testTimeout=60000 src/AppExerciseSwap.test.tsx src/workoutTypeSwap.test.ts src/movementChanges.test.ts
$L/vt.sh $L/vtB.log --testTimeout=60000 src/AppWorkoutRecovery.test.tsx
$L/vt.sh $L/vtC.log --testTimeout=60000 src/AppWorkoutControls.test.tsx src/AppMachinePhotos.test.tsx src/AppRepTarget.test.tsx src/AppPastWorkoutEditing.test.tsx src/AppExtraReps.test.tsx src/AppTrainTogether.test.tsx src/AppWorkoutLiveTime.test.tsx src/Tips.test.tsx
echo done
