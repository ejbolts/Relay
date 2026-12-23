cd /tmp/relay-review/unlock-queue
while [ ! -f batch4.done ]; do sleep 2; done
for m in light dark; do timeout 280 node sweep.mjs 8274 $m; done > sweep.txt 2>&1
timeout 280 node flow4.mjs 8274 > flow4.txt 2>&1
echo finished > batch5.done
