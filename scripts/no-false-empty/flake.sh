for i in 1 2 3; do
cd /tmp/relay-review/no-false-empty/altbase/frontend; timeout 900 taskset -c 2,3 npx vitest run src/AppOpeningData.test.tsx --testTimeout=60000 --hookTimeout=60000 > /tmp/relay-review/no-false-empty/flake-base-$i.log 2>&1
cd /home/user/wt/no-false-empty/frontend; timeout 900 taskset -c 2,3 npx vitest run src/AppOpeningData.test.tsx --testTimeout=60000 --hookTimeout=60000 > /tmp/relay-review/no-false-empty/flake-mine-$i.log 2>&1
done
