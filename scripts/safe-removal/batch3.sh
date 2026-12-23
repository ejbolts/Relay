while [ ! -f batch2.done ]; do sleep 3; done
for s in trio oldDraft twoPhones; do taskset -c 2,3 timeout 900 node flows.mjs 8278 $s > flow-$s.log 2>&1; done
echo done > batch3.done
