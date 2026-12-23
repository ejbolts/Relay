#!/usr/bin/env bash
# waits for the running checks, builds, restarts and repeats the checks that touch what changed
cd /home/user/wt/live-rings/frontend
(time taskset -c 1,2,3 npm run build) > /tmp/relay-review/live-rings/build4.log 2>&1; tail -5 /tmp/relay-review/live-rings/build4.log
cd /tmp/relay-review/live-rings; ./fresh.sh
taskset -c 1,2,3 node bell.mjs 8266 new 390x844 light,dark
taskset -c 1,2,3 node presence.mjs 8266 new 390x844,1440x900 light,dark
taskset -c 1,2,3 node presence.mjs 8265 old 390x844,1440x900 light,dark
taskset -c 1,2,3 node shots.mjs 8266 new 390x844 light
