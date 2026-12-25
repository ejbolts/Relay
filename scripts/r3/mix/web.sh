#!/usr/bin/env bash
# web.sh: the web tests in web.txt on tmp/preview. A failure is tried once more, alone, before it counts. Result: web.out
O=/tmp/relay-review/r3/mix; W=/tmp/relay-review/r3/when-free.sh; cd /home/user/wt/preview/frontend
{ echo "head $(git rev-parse --short HEAD), $(date -u +%H:%M)"; } > $O/web.out; i=0
run() { $W node_modules/.bin/vitest run --maxWorkers=2 --testTimeout=90000 --hookTimeout=90000 "$@" 2>&1 | sed 's/\x1b\[[0-9;]*m//g'; }
while read -r g; do i=$((i+1)); run $g > $O/web-$i.log
  echo "$i: $(grep -E '^ *Tests ' $O/web-$i.log | sed 's/ \+/ /g')" >> $O/web.out
  for f in $(grep -E '^ FAIL' $O/web-$i.log | awk '{print $2}' | sort -u); do run $f > $O/again-$(basename $f).log
    echo "   again $f:$(grep -E '^ *Tests ' $O/again-$(basename $f).log | sed 's/ \+/ /g')" >> $O/web.out; grep -E '^ FAIL' $O/again-$(basename $f).log | sort -u | cut -c1-200 >> $O/web.out; done
done < $O/web.txt; echo "done $(date -u +%H:%M)" >> $O/web.out
