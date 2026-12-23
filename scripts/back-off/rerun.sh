P='swaps onto the machine chosen in Browse all|toast sits above the weekly|Resume reopens a saved|resumed save refused|left running asks to be saved|discarding from the prompt'
F='src/features/workout/swapMachine.test.tsx src/features/workout/loggerTools.test.tsx src/features/workout/savedWorkouts.test.tsx src/features/workout/finishReview.test.tsx src/features/workout/exercises.test.tsx'
for d in /home/user/Relay/mobile /home/user/wt/back-off/mobile; do
  cd $d; n=$(echo $d | tr / _); taskset -c 2,3 npx jest -w 1 $F -t "$P" > /tmp/relay-review/back-off/rerun$n.log 2>&1; echo "jest $?" >> /tmp/relay-review/back-off/rerun$n.log
done
