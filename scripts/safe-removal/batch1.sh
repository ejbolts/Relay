taskset -c 2,3 timeout 1500 node shots.mjs 8278 after 390x844,360x780,440x956 > shots-after.log 2>&1
for f in "" offline trio; do taskset -c 2,3 node reset.mjs 8278; taskset -c 2,3 timeout 600 node fault.mjs 8278 after-${f:-online} $f > after-${f:-online}.log 2>&1; done
echo done >> batch1.done
