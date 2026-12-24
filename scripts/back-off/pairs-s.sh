for i in $(seq 1 12); do s=$(date +%s); python3 /home/user/Relay/measure/server/lock.py bash pair-s.sh $i 2>&1; echo "pair $i took $(( $(date +%s)-s )) s, ended $(date -u +%T)"; sleep 2; done
