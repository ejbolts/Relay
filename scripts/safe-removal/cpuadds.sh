while [ ! -f cpu.done ]; do sleep 2; done
for n in 1 2 3 4 5 6; do if [ $((n % 2)) = 1 ]; then f=mine; else f=base; fi; FIRST=$f taskset -c 2,3 timeout 420 node cpu.mjs 8377,8378 0 8 > cpuadd-$n.log 2>&1; done; echo done > cpuadd.done
