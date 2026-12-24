O=/tmp/relay-review/safe-removal/bench1
for n in 21 22 23 24 25 26 27 28; do if [ $((n % 2)) = 1 ]; then o="8277 8278"; else o="8278 8277"; fi; python3 /home/user/Relay/measure/server/lock.py bash /tmp/relay-review/safe-removal/pair.sh $n $o 2> $O/lane-$n.txt; done; echo done > $O/done
