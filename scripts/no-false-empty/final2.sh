cd /tmp/relay-review/no-false-empty; rm -f final2.log
r() { local o=$1; shift; timeout 900 taskset -c 2,3 "$@" > $o 2>&1; echo "$(date +%H:%M) $o $?" >> final2.log; }
for a in sample-heavy sample-regular; do r fin-flash-$a.log node flash.mjs 8270,8269 $a 9 1; done
for a in sample-heavy sample-regular; do r fin-alt-$a.log node opencmp.mjs 8269,8469 $a 9 1 0 alt-$a; done
echo done >> final2.log
