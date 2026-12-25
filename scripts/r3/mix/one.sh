#!/usr/bin/env bash
# one.sh <account>: changes, the real server's answers, the comparison
O=/tmp/relay-review/r3/mix; cd /home/user/wt/preview; export TZ=UTC; a=$1; N="taskset -c 2,3 nice -n 10"
$N node preview/check/changes.mjs $a $O/log-$a.json 2>/dev/null | grep -vE '^4..' 
$N preview/capture/run.sh replay.py $a $O/ans-$a-changed.json $O/log-$a.json 2>&1 | grep -vE 'alembic|starlette|TestClient'
$N node preview/check/compare.mjs $a $O/ans-$a-changed.json $O/log-$a.json 2>&1 | grep -v '^Preview refused' > $O/cmp-$a.out; cut -c1-240 $O/cmp-$a.out | head -${2:-90}
