cd /home/user/wt/back-off/frontend
sed 's/30_000/300_000/' src/AppExerciseSwap.test.tsx > src/tmpSlowSwap.test.tsx
npx vitest run src/tmpSlowSwap.test.tsx -t "asks every time" 2>&1 | grep -E "✓|×|Tests|Error:"
rm -f src/tmpSlowSwap.test.tsx
echo "-- base, unmodified test"
cd /home/user/Relay/frontend && npx vitest run src/AppExerciseSwap.test.tsx -t "asks every time" 2>&1 | grep -E "✓|×|Tests|Error:"
cd /home/user/wt/back-off/mobile; F=$(grep -rl "to every other" src/features | head -1); echo "-- native $F"
npx jest -w 1 --testTimeout 300000 $F -t "to every other" 2>&1 | grep -E "✓|✕|^Tests|^  ●"
cd ../backend && ../.venv/bin/python -m pytest -q tests/test_active_workouts.py 2>&1 | grep -E "passed|failed"
