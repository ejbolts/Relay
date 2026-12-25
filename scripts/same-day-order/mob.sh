cd /home/user/wt/same-day-order/mobile
npm run typecheck > /tmp/relay-review/same-day-order/mob.log 2>&1; echo "typecheck exit $?" >> /tmp/relay-review/same-day-order/mob.log
npx jest --maxWorkers=2 --findRelatedTests ../frontend/src/workoutResume.ts ../frontend/src/workoutFinish.ts >> /tmp/relay-review/same-day-order/mob.log 2>&1; echo "jest exit $?" >> /tmp/relay-review/same-day-order/mob.log
