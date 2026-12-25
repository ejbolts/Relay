#!/usr/bin/env bash
# relaxed.sh: the files that failed in web.out once more, with every vi.waitFor 20 times longer. Output: relaxed.out
O=/tmp/relay-review/r3/mix; cd /home/user/wt/preview/frontend; : > $O/relaxed.out
for f in $(grep -oE 'again src/[^:]+' $O/web.out | cut -d' ' -f2 | sort -u); do
  /tmp/relay-review/r3/when-free.sh node_modules/.bin/vitest run --config $O/relaxed.config.ts --maxWorkers=2 --testTimeout=90000 --hookTimeout=90000 $f > $O/relaxed.log 2>&1
  echo "$f: $(grep -E '^ *Tests ' $O/relaxed.log)" >> $O/relaxed.out; grep -E '^ FAIL|AssertionError|^Error' $O/relaxed.log | sort -u | head -4 >> $O/relaxed.out
done; echo done >> $O/relaxed.out
