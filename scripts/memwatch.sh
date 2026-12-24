#!/usr/bin/env bash
# Logs free memory and load every 20 s, so that a restart of the machine can be explained afterwards.
echo $$ > /tmp/relay-review/memwatch.pid
while :; do echo "$(date -u +%H:%M:%S) avail=$(awk '/MemAvailable/{print int($2/1024)}' /proc/meminfo)MB load=$(cut -d' ' -f1 /proc/loadavg) $(ps -eo rss=,comm= --sort=-rss | head -3 | awk '{printf "%s:%dMB ",$2,$1/1024}')"; sleep 20; done >> /tmp/relay-review/memwatch.log
