#!/bin/bash
cd /tmp/relay-review/save-shows; rm -f s2-*; while ! grep -q '^build 0' build.log; do sleep 3; done; export RELAY_PYTHON=/home/user/wt/save-shows/.venv/bin/python
while [ ! -f n-done ]; do sleep 3; done
restart() { # port tree
  for p in $(pgrep -f "uvicorn app.main:app.*--port $1 "); do [ "$(readlink /proc/$p/cwd)" = "$3" ] && kill $p; done; sleep 3
  setsid nohup bash /home/user/Relay/docs/reviews/2026-12-24-app-review/tools/serve.sh $1 $2 > serve-$1.log 2>&1 &
  for i in $(seq 60); do curl -sf http://127.0.0.1:$1/api/health >/dev/null && break; sleep 1; done; }
M=/home/user/wt/save-shows; P=/tmp/relay-review/save-shows/parent2; B=/home/user/relay-base
restart 8421 $M $M; restart 8422 $B $B
for d in 390x844 360x780 440x956; do timeout 90 node shots.mjs 8422 before $d; timeout 90 node shots.mjs 8421 after $d; done > s2-shots.txt 2>&1
restart 8421 $M $M; restart 8422 $B $B
timeout 150 node normal.mjs 8421 > s2-normal-mine.txt 2>&1; timeout 150 node normal.mjs 8422 > s2-normal-base.txt 2>&1
timeout 170 node open.mjs 8421 > s2-open-mine.txt 2>&1; timeout 170 node open.mjs 8422 > s2-open-base.txt 2>&1
for m in back-save back-delete two hang; do timeout 280 node more.mjs 8421 $m > n-$m.txt 2>&1; echo "exit $?" >> n-$m.txt; done
timeout 200 node cases.mjs 8421 delete all 40 > c-delete-all.txt 2>&1; timeout 200 node cases.mjs 8421 edit all 30 > c-edit-all.txt 2>&1
restart 8421 $P $M; timeout 150 node normal.mjs 8421 > s2-normal-parents.txt 2>&1; timeout 170 node open.mjs 8421 > s2-open-parents.txt 2>&1
restart 8421 $M $P
touch s2-done
