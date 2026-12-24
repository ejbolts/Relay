cd /tmp/relay-review/back-menus; : > round2-walk.txt
for g in start body friend sessions exercises home split offline live; do timeout 300 taskset -c 2,3 node walk.mjs 8285 360x780 $g >> round2-walk.txt 2>&1; echo "group $g exit $?" >> round2-walk.txt; done
timeout 600 taskset -c 2,3 node /tmp/relay-review/review-back-menus/edge.mjs 8285 > round2-edge.txt 2>&1; echo "edge exit $?" >> round2-edge.txt; echo done >> round2-walk.txt
