#!/usr/bin/env bash
# compare.sh [accounts]: the stand-in against the real server, untouched and after changes.mjs. Output: compare.out
O=/tmp/relay-review/r3/mix; cd /home/user/wt/preview; export TZ=UTC; N="taskset -c 2,3 nice -n 10"; : > $O/compare.out
for a in ${@:-new regular heavy edge}; do for how in untouched changed; do
  if [ $how = changed ]; then $N node preview/check/changes.mjs $a $O/log-$a.json >> $O/compare.out 2>&1; L=$O/log-$a.json; else L=; fi
  $N preview/capture/run.sh replay.py $a $O/ans-$a-$how.json $L 2>&1 | grep -vE 'alembic|starlette|TestClient' >> $O/compare.out
  echo "== $a $how" >> $O/compare.out; $N node preview/check/compare.mjs $a $O/ans-$a-$how.json $L >> $O/compare.out 2>&1
done; done; grep -E '^==|agree|changes' $O/compare.out
