#!/usr/bin/env bash
cd /tmp/relay-review/live-rings; ./fresh.sh
python3 /home/user/Relay/measure/server/lock.py node idle.mjs sample-heavy 4 both,ring,dot,away,none,workout
