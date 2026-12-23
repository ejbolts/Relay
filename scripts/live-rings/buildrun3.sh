#!/usr/bin/env bash
cd /home/user/wt/live-rings/frontend
(time taskset -c 1,2,3 npm run build) > /tmp/relay-review/live-rings/build5.log 2>&1; tail -5 /tmp/relay-review/live-rings/build5.log
cd /tmp/relay-review/live-rings; ./fresh.sh
taskset -c 1,2,3 node presence.mjs 8266 new 390x844,1440x900 light,dark
taskset -c 1,2,3 node reduced.mjs 8266 new system
taskset -c 1,2,3 node reduced.mjs 8266 new attribute
