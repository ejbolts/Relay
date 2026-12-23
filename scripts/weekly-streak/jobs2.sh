cd /tmp/relay-review/weekly-streak; rm -f sweep4.log
R="timeout 900 taskset -c 2,3 node"
$R media.mjs 8271 after sample-heavy >> sweep4.log 2>&1
$R sweep.mjs 8271 after sample-mwf big only=320,340,360,390,440 2>&1 | head -40 >> sweep4.log
$R sweep.mjs 8271 after sample-heavy 2>&1 | head -40 >> sweep4.log
$R media.mjs 8271 after sample-ended,sample-mwf >> sweep4.log 2>&1
$R media.mjs 8272 before sample-ended,sample-mwf >> sweep4.log 2>&1
$R sweep.mjs 8271 after sample-regular dark only=320,360,390,440 2>&1 | head -40 >> sweep4.log
$R sweep.mjs 8272 before sample-edge only=390 2>&1 | head -40 >> sweep4.log
$R media.mjs 8271 after sample-heavy >> sweep4.log 2>&1
$R media.mjs 8272 before sample-heavy >> sweep4.log 2>&1
echo finished >> sweep4.log
