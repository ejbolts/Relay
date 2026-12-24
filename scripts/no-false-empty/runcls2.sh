cd /tmp/relay-review/no-false-empty
for a in sample-regular sample-heavy; do timeout 400 taskset -c 2,3 node cls2.mjs 8270,8269 $a 1500 2 390x844 Training,Body loaded > cls2-$a.log 2>&1; done
timeout 400 taskset -c 2,3 node cls2.mjs 8270,8269 sample-regular 1500 2 360x780 Training loaded > cls2-360.log 2>&1
timeout 400 taskset -c 2,3 node cls2.mjs 8270,8269 sample-regular 1500 2 440x956 Training loaded > cls2-440.log 2>&1; echo done >> cls2-440.log
