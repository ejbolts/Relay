#!/bin/bash
# lane.sh log command...: one timing run through the lane
cd /tmp/relay-review/picker; l=$1; shift; python3 /home/user/Relay/measure/server/lock.py "$@" > $l 2>&1; echo "exit $?" >> $l
