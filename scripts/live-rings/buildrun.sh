#!/usr/bin/env bash
cd /home/user/wt/live-rings/frontend
(time taskset -c 1,2,3 npm run build) > /tmp/relay-review/live-rings/build3.log 2>&1; tail -5 /tmp/relay-review/live-rings/build3.log
cd /tmp/relay-review/live-rings; ./fresh.sh
for t in "8265 old" "8266 new"; do taskset -c 1,2,3 node bell.mjs $t 390x844 light,dark,stained; done
