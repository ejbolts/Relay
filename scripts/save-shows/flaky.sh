export RELAY_SLOTS=4; O=/tmp/relay-review/save-shows/flaky.log; rm -f $O
cd /home/user/wt/save-shows/frontend; for i in 1 2 3 4 5 6; do /tmp/relay-review/heavy.sh npx vitest run --maxWorkers=4 src/apiAfterSave.test.ts src/confirmedSaves.test.ts src/AppConfirmedSaves.test.tsx src/AppPastWorkoutEditing.test.tsx 2>&1 | grep "×\|Tests" >> $O; done
/tmp/relay-review/heavy.sh npx tsc -b >> $O 2>&1; echo "tsc $?" >> $O; echo done >> $O
