#!/bin/bash
L=/tmp/relay-review/safe-removal
while ! grep -q "^exit" $L/d17-py2.log; do sleep 5; done
bash $L/vt17.sh $L/d17big1.log src/AppWorkoutRecovery.test.tsx src/AppLaunchPrompts.test.tsx src/activeWorkoutSyncPoll.test.tsx src/releaseBuild.test.ts src/ReleaseAnnouncement.test.tsx src/ReleaseHistory.test.tsx src/releaseAnnouncements.test.ts src/finishedWorkoutQueue.test.ts src/activeWorkoutSync.test.ts --testTimeout=60000
bash $L/vt17.sh $L/d17big2.log src/AppTrainTogether.test.tsx src/AppPopupDialogs.test.tsx src/WorkoutAutoSaveSetting.test.tsx src/useReleaseAnnouncement.test.tsx src/useReleaseAnnouncement.silent.test.tsx --testTimeout=60000
