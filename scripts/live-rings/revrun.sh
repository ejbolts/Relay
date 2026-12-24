#!/usr/bin/env bash
# The reviewer's own script: both browsers awake, then each build alone.
cd /tmp/relay-review/live-rings/r2/rev
echo "== both awake (as the reviewer ran it)"; node reopen.mjs 7 sample-heavy base,new 2>&1 | grep -E "^(up|down)|Error|ms exceeded"
echo "== base alone"; node reopen.mjs 7 sample-heavy base 2>&1 | grep -E "^(up|down)|Error|ms exceeded"
echo "== new alone"; node reopen.mjs 7 sample-heavy new 2>&1 | grep -E "^(up|down)|Error|ms exceeded"
