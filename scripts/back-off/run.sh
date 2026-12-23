#!/bin/bash
# run.sh <log> <cmd...>
log="$1"; shift
"$@" > "$log" 2>&1; echo "done $?" >> "$log"
