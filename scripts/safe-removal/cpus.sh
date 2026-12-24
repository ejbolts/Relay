for n in 2 3 4 5 6; do taskset -c 2,3 timeout 420 node cpu.mjs 8377,8378 4 4 > cpu-$n.log 2>&1; done; echo done > cpu.done
