cd /home/user/wt/same-day-order/frontend
npx vitest related --run --maxWorkers=2 src/workoutResume.ts src/workoutFinish.ts release.json > /tmp/relay-review/same-day-order/web.log 2>&1; echo "exit $?" >> /tmp/relay-review/same-day-order/web.log
