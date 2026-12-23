cd /home/user/wt/back-off/frontend
C=$(ls .prettierrc* prettier.config.* 2>/dev/null | head -1); npx prettier --config $C --check $(git diff --name-only --relative=frontend origin/develop -- . | grep -E "tsx?$|json$") $(cd ..; git diff --name-only origin/develop -- mobile | grep tsx\\?$ | sed 's#^#../#') 2>&1 | tail -4; echo "prettier ${PIPESTATUS[0]}"
npx eslint $(git diff --name-only --relative=frontend origin/develop -- . | grep -E "tsx?$"); echo "eslint web $?"
cd ../mobile; npx eslint $(git diff --name-only --relative=mobile origin/develop -- . | grep -E "tsx?$"); echo "eslint mobile $?"
cd ..; .venv/bin/ruff check backend/tests/test_active_workouts.py; .venv/bin/ruff format --check backend/tests/test_active_workouts.py
cd backend && ../.venv/bin/python -m pytest -q tests/test_active_workouts.py 2>&1 | tail -4; cd ..
cd frontend; npx vitest run src/AppExerciseSwap.test.tsx -t "asks every time" 2>&1 | grep -E "✓|×|Tests|Error:"; 
cd ../mobile; npx jest -w 1 --testTimeout 300000 src/features/workout/exercises.test.tsx -t "from every type to every other" 2>&1 | grep -E "✓|✕|^Tests|^  ●"
