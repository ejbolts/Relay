# timing.sh <tag> <base port> <my port>: 3 x 3 reopenings per account, taking turns, 4x slower phone
cd /tmp/relay-review/no-false-empty
for i in 1 2 3; do for a in sample-heavy sample-regular; do
  timeout 900 python3 /home/user/Relay/measure/server/lock.py node opencmp.mjs $2,$3 $a 3 4 0 $1-$a >> timing-$1.log 2>&1
done; done; echo done >> timing-$1.log
