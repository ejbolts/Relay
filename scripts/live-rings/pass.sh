#!/usr/bin/env bash
# pass.sh size themes: clean servers, then old and new
./fresh.sh
for t in "8265 old" "8266 new"; do taskset -c 1,2,3 node shots.mjs $t $1 $2; done
