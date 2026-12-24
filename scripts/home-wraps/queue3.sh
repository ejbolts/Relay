T=/home/user/Relay/docs/reviews/2026-12-24-app-review/tools; O=/tmp/relay-review/home-wraps/wrap
timeout 900 taskset -c 2,3 node $T/wrap-check.mjs --port $1 --jobs 1 --no-crops --out $O/$2-home-all2-heavy --accounts sample-heavy --screens home-all --widths 320,360,390 > $O/$2-home-all2-heavy.log 2>&1; echo "$2-home-all2-heavy $? $(date +%T)" >> $O/done3.log
