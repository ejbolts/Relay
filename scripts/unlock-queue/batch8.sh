cd /home/user/wt/unlock-queue/frontend
npm run build > /tmp/relay-review/unlock-queue/build.log 2>&1; echo done $? >> /tmp/relay-review/unlock-queue/build.log
npx vitest run --testTimeout=60000 src/UnlockSpotlight.test.tsx src/AppRewards.test.tsx > /tmp/relay-review/unlock-queue/vt5.log 2>&1; echo vitest $? >> /tmp/relay-review/unlock-queue/vt5.log
npx eslint src/UnlockSpotlight.tsx src/UnlockSpotlight.test.tsx > /tmp/relay-review/unlock-queue/lint2.log 2>&1; echo eslint $? >> /tmp/relay-review/unlock-queue/lint2.log
cd /tmp/relay-review/unlock-queue
./restart.sh 8274 /home/user/wt/unlock-queue </dev/null >/dev/null 2>&1
for p in 8273 8274; do LATE=9000 timeout 200 node flow2.mjs $p offline "Incline Barbell Bench Press" 150 ; done > late.txt 2>&1
echo finished > batch8.done
