#!/bin/bash
export RELAY_SLOTS=4; O=/tmp/relay-review/save-shows; cd /home/user/wt/save-shows/mobile; rm -f $O/mobile.log
/tmp/relay-review/heavy.sh npm run -s typecheck > $O/mobile.log 2>&1; echo "mobile typecheck $?" >> $O/mobile.log
/tmp/relay-review/heavy.sh npx jest --maxWorkers=2 workoutDeletion workoutHistory homePending offlineQueries >> $O/mobile.log 2>&1; echo "mobile jest $?" >> $O/mobile.log
