cd /tmp/relay-review/no-false-empty
for i in 1 2 3; do timeout 200 taskset -c 2,3 node sweep.mjs 8269 sample-edge fail:all,fail:workouts,fail:workouts > edge-seq-$i.log 2>&1; done; echo done > edge.done
