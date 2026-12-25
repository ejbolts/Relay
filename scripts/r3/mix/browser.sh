#!/usr/bin/env bash
# browser.sh: preview/dist in Chromium, one browser at a time: the framed page on a phone and in a desktop window, the new parts,
# sign-up, two workouts, what needs the server, and every screen of each account. Logs browser-*.log, pictures preview/shots.
O=/tmp/relay-review/r3/mix; P=/tmp/relay-review/preview; F=/tmp/relay-review/r3/when-free.sh
curl -sf -o /dev/null http://127.0.0.1:8241/ || { cd /home/user/wt/preview; setsid nohup node preview/check/serve.mjs 8241 > $O/serve.log 2>&1 & sleep 3; }
run() { local name=$1; shift; timeout 2700 $F node "$@" > $O/browser-$name.log 2>&1; local c=$?; local bad; bad=$(grep -cE 'FAILED|PAGE ERROR|OUTSIDE|nothing answers|not reached|^ *(warning|error)|TimeoutError' $O/browser-$name.log)
  echo "$name: exit $c, $bad to look at"; grep -E 'FAILED|PAGE ERROR|OUTSIDE|nothing answers|not reached|TimeoutError' $O/browser-$name.log | sort | uniq -c | cut -c1-200 | head -8; }
run framed-phone $P/framed.mjs 390x844
run framed-desk $P/framed.mjs desk
run pause-phone $P/pause.mjs 390x844
run pause-desk $P/pause.mjs desk
run blocked $P/framed.mjs blocked
run new-parts $O/new-parts.mjs 390x844
run signup $P/signup.mjs
run workout-regular $P/workout.mjs regular next
run workout-new $P/workout.mjs new empty
run workout-edge $P/workout.mjs edge running
run workout-heavy $P/workout.mjs heavy next 200
run cardio-log $O/cardio-log.mjs
run pictures $P/pictures.mjs
run needs $P/needs.mjs
for a in ${TOURS:-new regular edge heavy}; do run tour-$a $P/tour.mjs $a all; done
