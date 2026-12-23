#!/usr/bin/env bash
cd /tmp/relay-review/faster-awards; B=/home/user/relay-base; M=/home/user/wt/faster-awards
./shot.sh $M after 390x844; ./shot.sh $M after 360x780; ./shot.sh $M after 440x956; ./shot.sh $B before 390x844; ./shot.sh $B before 360x780; ./shot.sh $B before 390x844 dark; ./shot.sh $M after 390x844 dark; ./shot.sh $M after 1440x900; ./shot.sh $B before 440x956; echo all done
