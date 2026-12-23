cd /home/user/wt/back-off/backend && ../.venv/bin/python -m pytest tests/test_active_workouts.py -rN -W ignore 2>&1 | tail -3; echo "pytest ${PIPESTATUS[0]}"
for d in /home/user/wt/back-off/mobile /home/user/Relay/mobile; do echo "== $d"; cd $d
npx jest -w 1 --testTimeout 300000 src/features/workout/loggerTools.test.tsx -t "to every other" 2>&1 | awk '/●.*every other/{f=1} f' | grep -v node_modules | head -45; done
