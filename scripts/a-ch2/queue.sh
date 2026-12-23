#!/bin/bash
L="python3 /home/user/Relay/measure/server/lock.py"
cd /tmp/relay-review/a-ch2
$L node exp.mjs card sample-heavy 5 4 off,h12 > r-card-heavy.log 2>&1
$L node exp.mjs tabs sample-heavy 6 4 off,t3,l3 > r-tabs-heavy.log 2>&1
$L node exp.mjs tick sample-heavy 3 4 off,r2 > r-tick-heavy.log 2>&1
$L node exp.mjs dialog sample-heavy 5 4 off,d16 > r-dialog-heavy.log 2>&1
echo done > queue.done
