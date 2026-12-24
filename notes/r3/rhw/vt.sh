cd /tmp/relay-review/r3/rhw
for i in 1 2 3; do for t in basesrc src; do for f in WorkoutReactionControl SharedWorkoutHistory; do
 L=$(cut -d' ' -f1 /proc/loadavg); (cd $t/frontend && taskset -c 2,3 timeout 200 npx vitest run src/$f.test.tsx > ../../vt-$t-$f-$i.log 2>&1); echo "$i $t $f load=$L exit=$? $(grep -E 'Tests |Duration' vt-$t-$f-$i.log | tr -s ' ' | tr '\n' '|') $(grep -E '^ *(FAIL|×)' vt-$t-$f-$i.log | sort -u | cut -c1-140 | head -4 | tr '\n' ';')"
done; done; done; echo DONEVT
