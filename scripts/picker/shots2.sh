cd /tmp/relay-review/picker
n(){ [ $(date -r "$1" +%d 2>/dev/null) = 24 ]; }
for i in 1 2 3; do for x in "8373 ma" "8374 mb"; do set -- $x
n $2/pick-selected-regular-440x956.png || timeout 200 taskset -c 2,3 node look2.mjs $1 $2 sample-regular 440x956 open,search,selected
n $2/pick-selected-regular-390x844-dark.png || timeout 200 taskset -c 2,3 node look2.mjs $1 $2 sample-regular 390x844 open,selected 100 dark
n $2/pick-selected-regular-360x780-t200.png || timeout 200 taskset -c 2,3 node look2.mjs $1 $2 sample-regular 360x780 open,selected 200
done; done; echo done
