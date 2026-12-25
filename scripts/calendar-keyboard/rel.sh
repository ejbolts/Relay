cd /home/user/wt/calendar-keyboard/frontend
npx vitest run --maxWorkers=2 $(cat /tmp/relay-review/calendar-keyboard/tests.txt) src/appStyles.test.ts > /tmp/relay-review/calendar-keyboard/rel.txt 2>&1; echo "exit $?" >> /tmp/relay-review/calendar-keyboard/rel.txt
