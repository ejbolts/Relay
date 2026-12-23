cd /tmp/relay-review/b-browser
for turn in "1 base 8279" "1 mine 8280" "2 mine 8280" "2 base 8279"; do set -- $turn
python3 /home/user/Relay/measure/server/lock.py node bench.mjs --port $3 --account sample-heavy --runs 5 --only workout > /tmp/relay-review/back-off/bench-$2-$1.jsonl 2> /tmp/relay-review/back-off/bench-$2-$1.err; echo "$turn exit $?"; done
