#!/usr/bin/env bash
# Which build is timed, and which one is awake beside it with its workout open.
cd /tmp/relay-review/live-rings
echo "== awake together: base and base"; AWAKE=1 node r2/re.mjs 6 base,base2 2>&1 | grep -E "^up|Error|no answer"
echo "== awake together: new and new"; AWAKE=1 node r2/re.mjs 6 new,new2 2>&1 | grep -E "^up|Error|no answer"
echo "== awake together: base and new"; AWAKE=1 node r2/re.mjs 6 new,base 2>&1 | grep -E "^up|Error|no answer"
