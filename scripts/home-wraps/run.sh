#!/bin/bash
# run.sh mode widths name [css] [sel] [extra] : on dev server 8282
cd /tmp/relay-review/home-wraps; taskset -c 1,2,3 node lab.mjs ${PORT:-8282} ${ACC:-sample-regular} "$1" "$2" lab/$3 "${4:--}" "${5:--}" "${6:-{\}}"
