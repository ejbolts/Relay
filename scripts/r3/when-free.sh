#!/usr/bin/env bash
# when-free.sh <command…>: take one of the four places of heavy.sh, wait for 3,000 MB, then run it on cores 2-3 with low priority.
# Inside a script that has a place already (HEAVY_HELD=1) it takes no second one.
[ -n "$HEAVY_HELD" ] || exec env HEAVY_HELD=1 /tmp/relay-review/heavy.sh "$0" "$@"
until [ "$(free -m | awk '/Mem:/{print $7}')" -ge 3000 ]; do sleep 5; done
exec taskset -c 2,3 nice -n 10 "$@"
