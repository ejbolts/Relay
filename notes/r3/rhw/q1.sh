cd /tmp/relay-review/r3/rhw
T=/home/user/Relay/docs/reviews/2026-12-24-app-review/tools
nohup taskset -c 2,3 $T/serve.sh 8325 $PWD/src > s8325.log 2>&1 & echo $! > s8325.pid
until curl -s -o /dev/null http://127.0.0.1:8325/; do sleep 2; done
for L in "full 2600" "half 4200" "third 3000"; do set -- $L
 for P in "8325 a" "8326 b"; do
  [ "$P $1" = "8326 b half" ] && continue
  taskset -c 2,3 node home.mjs $P sample-regular $1 320,360,390,412,440,690 light 16 $2
 done; done
echo DONE1
