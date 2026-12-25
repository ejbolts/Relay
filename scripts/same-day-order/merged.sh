export RELAY_SLOTS=4; H=/tmp/relay-review/heavy.sh; O=/tmp/relay-review/same-day-order; cd $O/merged
$H /home/user/wt/same-day-order/.venv/bin/python -m pytest -q backend/tests/test_workout_order.py backend/tests/test_exercise_list_answers.py >$O/m-py.txt 2>&1; echo "exit $?" >>$O/m-py.txt
cd frontend; $H npx tsc -b >$O/m-tsc.txt 2>&1; echo "exit $?" >>$O/m-tsc.txt
$H npx vitest run --maxWorkers=2 src/workoutOrder.test.ts src/pendingWorkoutPreview.test.ts src/historyWindow.test.ts src/finishSummary.test.ts >$O/m-vt.txt 2>&1; echo "exit $?" >>$O/m-vt.txt
