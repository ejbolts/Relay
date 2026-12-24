cd /tmp/relay-review/split-wraps
S=/tmp/claude-0/s/417721185367/scratchpad
until [ -f fix/wrap.done ]; do sleep 1; done
bash $S/restart83.sh; bash $S/restart84.sh
for x in "360x780 sample-regular" "390x844 sample-regular" "440x956 sample-regular" "390x844 sample-regular dark" "320x568 sample-regular"; do for p in "8284 before" "8283 after"; do taskset -c 2,3 timeout 300 node media-top.mjs $p $x; done; done
echo TOPDONE
bash $S/restart83.sh
for a in sample-edge sample-regular; do for d in 360x780 390x844 440x956; do taskset -c 2,3 timeout 500 node media.mjs 8283 after $d $a; done; done
for x in "390x844 sample-regular dark" "320x568 sample-edge" "1440x900 sample-regular"; do taskset -c 2,3 timeout 500 node media.mjs 8283 after $x; done
echo ALLDONE
