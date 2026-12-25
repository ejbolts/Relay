R=/tmp/relay-review/split-day-order; W=/home/user/wt/split-day-order
cd $W/frontend; npx tsc -b; echo "tsc $?"; npx eslint src/trainingSplit.ts src/upNextDone.ts src/progressChart.ts; echo "eslint $?"; npm run build > $R/build.log 2>&1; echo "build $?"
cd $W/mobile; npm run typecheck > $R/mob.log 2>&1; echo "typecheck exit $?" >> $R/mob.log; npx jest --maxWorkers=2 $(grep -rlE 'upNextDone|trainingSplit|UpNext|splitPreview' src --include=*.test.ts --include=*.test.tsx) >> $R/mob.log 2>&1; echo "jest exit $?" >> $R/mob.log
cd $W/frontend; npx vitest related --run --maxWorkers=2 src/trainingSplit.ts src/upNextDone.ts src/splitFollowCases.json release.json > $R/web.log 2>&1; echo "exit $?" >> $R/web.log
