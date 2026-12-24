# slow.sh <label>: when do rewards arrive on a normal and a slow line?
cd /tmp/relay-review/unlock-queue
./restart.sh ${PORT:-8274} ${2:-/home/user/wt/unlock-queue} </dev/null >/dev/null 2>&1
L="python3 /home/user/Relay/measure/server/lock.py"
for c in "0:100000 Back Squat:145" "300:1000 Deadlift:230" "300:1000 Barbell Bench Press:140"; do n=${c%% *}; x=${c#* }; echo "=== $1 line $n $x"; SLOW=$n WAIT=2500 $L timeout 220 node flow2.mjs ${PORT:-8274} online "${x%%:*}" ${x##*:}; done > slow-$1.txt 2>&1
echo finished > slow-$1.done
