cd /tmp/relay-review/safe-removal/d21
timeout 1500 node shots.mjs 8277 after both,long full > a1.log 2>&1
timeout 1500 node shots.mjs 8277 after finished,ended,here,changed > a2.log 2>&1
BIG=1 timeout 1200 node shots.mjs 8277 after both,long full > a3.log 2>&1
timeout 1200 node shots.mjs 8278 before both,long,changed > b1.log 2>&1
echo finished
