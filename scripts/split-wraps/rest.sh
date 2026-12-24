cd /tmp/relay-review/split-wraps/bars; W=320,344,360,390,440
timeout 200 taskset -c 2,3 node stress.mjs 8283 new
timeout 200 taskset -c 2,3 node bars.mjs 8283 new sample-heavy dark 100 $W "" 1
for a in sample-regular sample-heavy sample-edge; do timeout 200 taskset -c 2,3 node bars.mjs 8283 new $a dark 200 $W "" 1; done
timeout 200 taskset -c 2,3 node bars.mjs 8390 base sample-regular dark 200 $W
for x in "320x568 light" "360x780 light" "390x844 light" "390x844 dark" "440x956 light"; do set -- $x; timeout 200 taskset -c 2,3 node ../media-top.mjs 8283 after $1 sample-regular $2; done
echo ALL DONE
