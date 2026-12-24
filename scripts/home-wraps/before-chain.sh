#!/bin/bash
# once the base's checks are done: its pictures and recording
cd /tmp/relay-review/home-wraps
while ! grep -q EXTRA wrap/done-before.log; do sleep 4; done
for part in home half block legend reaction; do timeout 400 taskset -c 2,3 node media.mjs 8281 before sample-regular $part; done > media-before.log 2>&1
timeout 200 taskset -c 2,3 node gif.mjs 8281 before > gif-before.log 2>&1; echo CHAIN >> media-before.log
