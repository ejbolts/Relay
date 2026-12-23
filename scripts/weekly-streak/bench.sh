cd /tmp/relay-review/weekly-streak; rm -f bench-*.log
for round in 1 2; do
for s in "base /home/user/relay-base" "after /home/user/wt/weekly-streak"; do set -- $s
python3 /home/user/Relay/measure/server/lock.py python3 /tmp/relay-review/b-server/bench.py --root $2 --cap none --serve-port 8272 --account sample-heavy --runs 7 --only "profile|dashboard" --label $1-$round > bench-$1-$round.log 2> bench-$1-$round.err; echo "exit $?" >> bench-$1-$round.err
done; done; echo finished > bench-done.log
