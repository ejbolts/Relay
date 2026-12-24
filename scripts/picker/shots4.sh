cd /tmp/relay-review/picker
for z in 390x844 440x956 360x780; do for x in "8373 ma" "8374 mb"; do set -- $x; timeout 170 taskset -c 2,3 node look2.mjs $1 $2 sample-regular $z open,search,selected & done; wait; done; echo done
