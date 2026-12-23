cd /tmp/relay-review/unlock-queue
while [ ! -f batch9.done ]; do sleep 2; done
./restart.sh 8274 /home/user/wt/unlock-queue </dev/null >/dev/null 2>&1; ./restart.sh 8273 /home/user/relay-base </dev/null >/dev/null 2>&1
for p in 8273 8274; do LATE=6000 timeout 200 node flow2.mjs $p offline "Back Squat" 145 ; done > late.txt 2>&1
echo finished > batch10.done
