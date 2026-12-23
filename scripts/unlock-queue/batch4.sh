cd /tmp/relay-review/unlock-queue
while [ ! -f batch3.done ]; do sleep 2; done
L="python3 /home/user/Relay/measure/server/lock.py"
./restart.sh 8273 /home/user/relay-base </dev/null >/dev/null 2>&1; ./restart.sh 8274 /home/user/wt/unlock-queue </dev/null >/dev/null 2>&1
for p in 8273 8274; do /home/user/Relay/.venv/bin/python mkmythic.py $p; done > mk.txt 2>&1
for i in 1 2; do $L timeout 200 node fps.mjs 8273 before; $L timeout 200 node fps.mjs 8274 after; done > fps.txt 2>&1
taskset -c 2,3 timeout 500 node media.mjs 8273 before > media.txt 2>&1
taskset -c 2,3 timeout 500 node media.mjs 8274 after >> media.txt 2>&1
echo finished > batch4.done
