cd /tmp/relay-review/unlock-queue
while [ ! -f batch6.done ]; do sleep 2; done
./restart.sh 8274 /home/user/wt/unlock-queue </dev/null >/dev/null 2>&1
python3 /home/user/Relay/measure/server/lock.py timeout 280 node record.mjs 8274 "Back Squat" 145 video2 > record2.txt 2>&1
taskset -c 2,3 timeout 280 node flow5.mjs 8274 > flow5.txt 2>&1
./restart.sh 8274 /home/user/wt/unlock-queue </dev/null >/dev/null 2>&1
taskset -c 2,3 timeout 280 node flow1.mjs 8274 finish > n-finish.txt 2>&1
echo finished > batch7.done
