cd /tmp/relay-review/unlock-queue
while [ ! -f batch1.done ]; do sleep 2; done
cd /home/user/wt/unlock-queue/frontend
npx eslint src/{UnlockSpotlight,UnlockSpotlight.test,AppRewards.test,App,ProfileIdentity,ProfileScreen,ProfileBorderPicker,SharedProfiles}.tsx src/{shownUnlocks,useAppInUse,profileUnlocks,api}.ts > /tmp/relay-review/unlock-queue/lint.log 2>&1; echo eslint $? >> /tmp/relay-review/unlock-queue/lint.log
npx prettier --check src/{UnlockSpotlight,UnlockSpotlight.test,AppRewards.test,App,ProfileIdentity,ProfileScreen,ProfileBorderPicker,SharedProfiles}.tsx src/{shownUnlocks,useAppInUse,profileUnlocks,api}.ts src/unlockSpotlight.css release.json ../docs/RELEASE-NOTES.md ../docs/TECHNICAL-REFERENCE.md ../mobile/PARITY.md >> /tmp/relay-review/unlock-queue/lint.log 2>&1; echo prettier $? >> /tmp/relay-review/unlock-queue/lint.log
npx vitest run src/UnlockSpotlight.test.tsx > /tmp/relay-review/unlock-queue/vt1.log 2>&1
cd /tmp/relay-review/unlock-queue
for m in left many; do ./restart.sh 8274 /home/user/wt/unlock-queue </dev/null >/dev/null 2>&1; timeout 240 node flow3.mjs 8274 $m > n3-$m.txt 2>&1; done
/home/user/Relay/.venv/bin/python mkmythic.py 8274 > mk.txt 2>&1
timeout 280 node mythic.mjs 8274 after > my-after.txt 2>&1
echo finished > batch2.done
