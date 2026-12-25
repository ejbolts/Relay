cd /home/user/wt/ranking-assisted/frontend
RELAY_SLOTS=4 /tmp/relay-review/heavy.sh npx vitest run --maxWorkers=2 src/finishSummary.test.ts src/AppFinishSummary.test.tsx src/FinishedWorkoutPopup.test.tsx src/progressChart.test.ts; echo "web tests exit $?"
RELAY_SLOTS=4 /tmp/relay-review/heavy.sh npm run build; echo "build exit $?"
npx tsc -b --noEmit; echo "tsc exit $?"; npx eslint $(git diff --name-only ebad63c9 --relative . | grep -E 'tsx?$'); echo "eslint exit $?"; npx prettier --check src release.json; echo "prettier exit $?"
cd ../mobile
RELAY_SLOTS=4 /tmp/relay-review/heavy.sh npm run typecheck; echo "mobile typecheck exit $?"
RELAY_SLOTS=4 /tmp/relay-review/heavy.sh npx jest --maxWorkers=2 src/features/workout/finishReview.test.tsx; echo "mobile tests exit $?"
echo ALLDONE
