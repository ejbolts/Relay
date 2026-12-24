O=/tmp/relay-review/unsaved/bench; mkdir -p $O; rm -f $O/*
B="node /tmp/relay-review/b-browser/bench.mjs --account sample-heavy --runs 1 --only workout"
for i in 1 2 3 4 5 6; do
  a="$B --port 8284 > $O/base-$i.jsonl 2> $O/base-$i.err"; b="$B --port 8283 > $O/mine-$i.jsonl 2> $O/mine-$i.err"
  [ $((i % 2)) = 0 ] && { t=$a; a=$b; b=$t; }
  python3 /home/user/Relay/measure/server/lock.py bash -c "$a; $b"; echo "pair $i $(date +%T)"
done > $O/log.txt 2>&1; echo done >> $O/log.txt
