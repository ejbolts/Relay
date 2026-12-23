cd /tmp/relay-review/unlock-queue
while [ ! -f batch8.done ]; do sleep 2; done
./restart.sh 8274 /home/user/wt/unlock-queue </dev/null >/dev/null 2>&1
L="python3 /home/user/Relay/measure/server/lock.py"
rm -rf video3; $L timeout 280 node record.mjs 8274 "Back Squat" 145 video3 > record3.txt 2>&1
./restart.sh 8274 /home/user/wt/unlock-queue </dev/null >/dev/null 2>&1; ./restart.sh 8273 /home/user/relay-base </dev/null >/dev/null 2>&1
for x in "Back Squat:145" "Deadlift:230" "Barbell Bench Press:140"; do for p in 8273 8274; do echo "=== $p $x"; WAIT=2500 $L timeout 200 node flow2.mjs $p online "${x%%:*}" ${x##*:}; done; done > timing2.txt 2>&1
echo finished > batch9.done
