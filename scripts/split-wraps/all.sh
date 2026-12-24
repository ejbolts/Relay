cd /tmp/relay-review/split-wraps/bars; W=320,344,360,390,440
for a in sample-regular sample-heavy sample-edge sample-new sample-admin sample-avery sample-blake sample-casey sample-devon sample-ellis sample-frankie sample-gray sample-harper sample-indigo sample-jules sample-kit sample-lennox; do
  timeout 200 taskset -c 2,3 node bars.mjs 8283 new $a light 100 $W
  timeout 200 taskset -c 2,3 node bars.mjs 8390 base $a light 100 $W
done
for a in sample-regular sample-heavy sample-edge; do timeout 200 taskset -c 2,3 node bars.mjs 8283 new $a dark 200 $W; timeout 200 taskset -c 2,3 node bars.mjs 8390 base $a dark 200 $W; done
echo ALL DONE
