#!/usr/bin/env bash
# server.sh: the server tests in server.txt on tmp/preview. Result: server.out
O=/tmp/relay-review/r3/mix; cd /home/user/wt/preview; echo "head $(git rev-parse --short HEAD), $(date -u +%H:%M)" > $O/server.out; i=0
while read -r g; do i=$((i+1)); taskset -c 2,3 nice -n 10 .venv/bin/python -m pytest -n 2 -p no:cacheprovider --basetemp=$O/base --tb=short $g > $O/server-$i.log 2>&1
  echo "$i: $(tail -1 $O/server-$i.log)" >> $O/server.out; grep -E '^(FAILED|ERROR)' $O/server-$i.log | cut -c1-250 >> $O/server.out; done < $O/server.txt; echo "done $(date -u +%H:%M)" >> $O/server.out
