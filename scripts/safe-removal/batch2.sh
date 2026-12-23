P=8278; T="taskset -c 2,3 timeout 900"
$T node shots.mjs $P after 390x844,360x780,440x956 > shots-after.log 2>&1
$T node reset.mjs $P; $T node fault.mjs $P after-online > after-online.log 2>&1
$T node reset.mjs $P; $T node fault.mjs $P after-offline offline > after-offline.log 2>&1
$T node reset.mjs $P; $T node fault.mjs $P after-offline-trio offline trio > after-offline-trio.log 2>&1
for s in trio lost oldDraft undoAll edit editOffline twoPhones; do $T node flows.mjs $P $s > flow-$s.log 2>&1; done
$T node sweep.mjs $P sample-regular > sweep-regular.log 2>&1
$T node sweep.mjs $P sample-edge dark > sweep-edge.log 2>&1
$T node shots.mjs $P after 390x844 sample-heavy dark > shots-dark.log 2>&1
echo done > batch2.done
