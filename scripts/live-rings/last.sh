#!/usr/bin/env bash
cd /tmp/relay-review/live-rings
echo "== heavy, one browser awake"; node r2/re.mjs 7 new,base 2>&1 | grep -E "^(up|down)|Error|no answer"
echo "== regular, one browser awake"; ACCOUNT=sample-regular node r2/re.mjs 7 base,new 2>&1 | grep -E "^(up|down)|Error|no answer"
