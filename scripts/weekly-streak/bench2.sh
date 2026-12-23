cd /tmp/relay-review/weekly-streak; rm -f bench2-*
for round in 1 2 3; do
for s in "after /home/user/wt/weekly-streak" "base /home/user/relay-base"; do set -- $s
python3 /home/user/Relay/measure/server/lock.py python3 /tmp/relay-review/b-server/bench.py --root $2 --cap none --serve-port 8272 --account sample-heavy --runs 15 --only "open/(dashboard compact|own profile)$" --label $1-$round > bench2-$1-$round.log 2>> bench2.err
done; done; echo finished > bench2-done.log
