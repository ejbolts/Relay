cd /tmp/relay-review/weekly-streak
timeout 900 taskset -c 2,3 node offline.mjs > offline.log 2>&1
C=only=360,390,440
for j in "8271 after sample-heavy only=320,330,340,350,360,390,440" "8271 after sample-ended" "8272 before sample-mwf only=320,360,390,440" "8271 after sample-new only=320,360,390,440,1440" "8271 after sample-mwf dark $C" "8271 after sample-mwf big only=320,360,390,440" "8271 after sample-edge only=320,360,390,440,690" "8272 before sample-heavy $C" "8271 after sample-paused $C" "8272 before sample-ended $C"; do timeout 900 taskset -c 2,3 node sweep.mjs $j 2>&1 | head -30 >> sweep3.log; done
timeout 900 taskset -c 2,3 node older.mjs > older.log 2>&1
echo finished >> sweep3.log
timeout 900 taskset -c 2,3 node offline.mjs > offline.log 2>&1
echo finished2 >> sweep3.log
