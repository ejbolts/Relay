# queue.sh <tag> <ports>: 3 rounds x 3 per account, each its own place in the timing lane
cd /tmp/relay-review/no-false-empty
for i in 1 2 3; do for a in sample-heavy sample-regular; do
  setsid nohup timeout 7200 python3 /home/user/Relay/measure/server/lock.py timeout 240 node opencmp.mjs $2 $a 3 4 0 $1-$a > q-$1-$a-$i.log 2>&1 &
  sleep 1
done; done
