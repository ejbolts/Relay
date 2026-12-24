cd /tmp/relay-review/picker
t="timeout 170 taskset -c 2,3 node look2.mjs"
$t $1 $2 sample-regular 360x780,390x844,440x956 open,search,selected
$t $1 $2 sample-regular 320x568 open,selected
$t $1 $2 sample-regular 390x844 open,selected 100 dark
$t $1 $2 sample-regular 360x780 open,selected 200
