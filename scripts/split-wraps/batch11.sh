cd /tmp/relay-review/split-wraps
W() { taskset -c 2,3 timeout 1800 node /home/user/Relay/docs/reviews/2026-12-24-app-review/tools/wrap-check.mjs --port $1 --jobs 1 --accounts sample-edge,sample-regular --screens $3 --widths 320,344,360,390,412,440 --baseline /tmp/relay-review/a-wrap/baseline.json --out w11-$2-$3 $4 > w11-$2-$3.log 2>&1; echo "WRAP $2 $3 exit $?"; }
M() { taskset -c 2,3 timeout 500 node media.mjs "$@"; }
{
bash /tmp/claude-0/s/417721185367/scratchpad/restart83.sh; bash /tmp/claude-0/s/417721185367/scratchpad/restart84.sh
for s in split settings settings-popups exercise; do t=; [ $s = split ] && t=--touch; W 8283 after $s $t; done; W 8284 before exercise
echo WRAPDONE
for a in "sample-edge light" "sample-regular dark"; do taskset -c 2,3 timeout 900 node sweep.mjs 8283 after $a; taskset -c 2,3 timeout 900 node sweep.mjs 8284 before $a; done
echo SWEEPDONE
bash /tmp/claude-0/s/417721185367/scratchpad/restart83.sh; bash /tmp/claude-0/s/417721185367/scratchpad/restart84.sh
for a in sample-edge sample-regular; do for d in 360x780 390x844 440x956; do M 8284 before $d $a; M 8283 after $d $a; done; done
for x in "390x844 sample-regular dark" "320x568 sample-edge" "1440x900 sample-regular"; do M 8284 before $x; M 8283 after $x; done
echo ALLDONE
} > batch11.log 2>&1
