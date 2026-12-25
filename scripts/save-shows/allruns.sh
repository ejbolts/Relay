#!/bin/bash
cd /tmp/relay-review/save-shows; rm -f n-done
for m in undo refused lost reopen closing offline hang account device2 two; do timeout 200 node more.mjs 8421 $m > n-$m.txt 2>&1; echo "exit $?" >> n-$m.txt; done
for c in "edit list" "delete list" "delete all" "finish list" "cardio list" "checkin list" "merge list" "merge all"; do set -- $c; timeout 200 node cases.mjs 8421 $1 $2 30 > c-$1-$2.txt 2>&1; echo "exit $?" >> c-$1-$2.txt; done
touch n-done
