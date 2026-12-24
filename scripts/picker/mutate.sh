cd /home/user/wt/picker/frontend; F=src/useTapOnShownRow.ts; cp $F /tmp/relay-review/picker/hook.keep
run(){ echo "== $1"; cmp -s $F /tmp/relay-review/picker/hook.keep && echo "NOT MUTATED"; timeout 300 taskset -c 2,3 npx vitest run --testTimeout=60000 -t "a tap while" src/ExercisePicker.test.tsx 2>&1 | grep -E "^ +(×|✗)|Tests |FAIL" | sort -u | cut -c1-150; cp /tmp/relay-review/picker/hook.keep $F; }
sed -i 's/landed.shown \&\& //' $F; run "without the landing time"
sed -i 's/ \&\& landed.row === rowAt(event.target)//' $F; run "without comparing rows"
sed -i '/onPointerCancelCapture/,/^    },/s/landedRef.current = null;//' $F; run "without clearing on scroll"
sed -i 's/      event.stopPropagation();//' $F; run "without stopping the click"
