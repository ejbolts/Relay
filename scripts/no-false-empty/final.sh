cd /tmp/relay-review/no-false-empty
bash tsc.sh
bash tests.sh s6.log src/AppExerciseSwap.test.tsx src/AppOpeningData.test.tsx src/AppStartup.test.tsx src/AppLaunchPrompts.test.tsx src/AppWorkoutRecovery.test.tsx src/CardioScreen.test.tsx src/CardioGoalCard.test.tsx src/BodyCompositionScreen.test.tsx src/BodyHistoryWeightChange.test.tsx src/homePendingReads.test.ts src/savedSettingsFirst.test.tsx src/firstHome.test.ts src/bodyMeasurementStore.test.ts src/HomeInsightCards.test.tsx src/WorkoutLoggerRestTimer.test.tsx
cd /home/user/wt/no-false-empty; F=$(git diff --name-only --diff-filter=AM origin/feature/weekly-streak | grep -E "\.(tsx?|css|json|md)$"; git diff --name-only HEAD)
cd frontend; (npx eslint --config $(ls eslint.config.*) $(echo "$F" | grep -E "^frontend/.*\.tsx?$" | sort -u | sed 's#^frontend/##'); echo "eslint $?"; npx prettier --check $(echo "$F" | sort -u | sed 's#^frontend/##; s#^docs/#../docs/#'); echo "prettier $?") > /tmp/relay-review/no-false-empty/lint.log 2>&1
