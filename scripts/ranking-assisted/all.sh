cd /tmp/relay-review/ranking-assisted
for d in 390x844 360x780 440x956; do node show.mjs $1 $2 $d; done
node show.mjs $1 $2 390x844 dark
