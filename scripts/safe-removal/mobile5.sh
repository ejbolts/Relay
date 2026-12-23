O=/tmp/relay-review/safe-removal; W=/home/user/wt/safe-removal
T='joins a code from a link once signed in|swaps onto the machine chosen in Browse all|changing type asks every time|Resume reopens a saved workout|a resumed save refused because another device'
run() { cd $W/mobile; echo "at $(git rev-parse --short HEAD)" > $O/mobile5-$1.log; taskset -c 2,3 npx jest --maxWorkers=1 --testTimeout=180000 src/features/train/trainTogether.test.tsx src/features/workout/loggerTools.test.tsx src/features/workout/savedWorkouts.test.tsx src/features/workout/swapMachine.test.tsx -t "$T" >> $O/mobile5-$1.log 2>&1; echo "exit $?" >> $O/mobile5-$1.log; }
run mine
git -C $W checkout -q --detach origin/develop && run base
git -C $W checkout -q feature/safe-exercise-removal; echo "back on $(git -C $W branch --show-current)" >> $O/mobile5-base.log
