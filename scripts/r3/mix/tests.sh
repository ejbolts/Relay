#!/usr/bin/env bash
# tests.sh <numbers…>: on tmp/preview, the types, then the web and server tests these pull requests change or lean on, then the merge guards.
O=/tmp/relay-review/r3/mix; W=/home/user/wt/preview; F=/tmp/relay-review/r3/when-free.sh
cd $O && python3 touched.py "$@" > /dev/null; python3 near.py "$@" > near.txt
# Two branches can merge without a conflict and still not compile: #681 and #732 did.
(cd $W/frontend && $F node_modules/.bin/tsc -b > $O/types.log 2>&1) || { echo 'TYPES FAIL'; cut -c1-300 $O/types.log | head -20; exit 1; }; echo "types clean ($(date -u +%H:%M))"
T=$(grep '^backend/' $O/near.txt | tr '\n' ' '); [ -n "$T" ] && (cd $W && $F .venv/bin/python -m pytest -n 2 -q -p no:cacheprovider --basetemp=$O/base --tb=short $T > $O/near-server.log 2>&1; grep -E '^(FAILED|ERROR)|passed|failed' $O/near-server.log | cut -c1-240)
cd $W/frontend; for g in $(grep '^src/' $O/near.txt | paste -sd, | sed -E 's/(([^,]+,){7}[^,]+),/\1 /g'); do
  $F node_modules/.bin/vitest run --config $O/relaxed.config.ts --maxWorkers=2 --testTimeout=90000 --hookTimeout=90000 ${g//,/ } > $O/near.log 2>&1
  grep -E '^ FAIL|^AssertionError|^Error|^ *Tests ' $O/near.log | sort -u | cut -c1-240; done
echo "guards ($(date -u +%H:%M))"; $F python3 /tmp/relay-review/merge-order.py --no-fetch --only merge 2>&1 | grep -E 'CONFLICT|BROKEN|^->|does not say so' | cut -c1-240
