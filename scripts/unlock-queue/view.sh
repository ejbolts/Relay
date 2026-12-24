# view.sh <tags...>: each tag has <tag>.css ("now" has none); writes q1.png (1440) and q2.png (390)
cd /tmp/relay-review/unlock-queue
for g in "$@"; do f=$g.css; [ $g = now ] && f=-; taskset -c 2,3 node proto.mjs ${PORT:-8273} $f $g & done; wait
F=""; for g in "$@"; do for t in 2500 5500 8500; do F="$F p-$g-1440x900-$t.png"; done; done; /home/user/Relay/.venv/bin/python sheet.py q1.png 3 620 $F
F=""; for g in "$@"; do for t in 2500 5500 8500; do F="$F p-$g-390x844-$t.png"; done; done; /home/user/Relay/.venv/bin/python sheet.py q2.png 9 200 $F
