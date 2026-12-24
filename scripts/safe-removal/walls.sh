n=0; for f in base mine base mine; do n=$((n+1)); python3 /home/user/Relay/measure/server/lock.py timeout 150 node wall.mjs 8277,8278 $f 7 > wall-$n.log 2>&1; done; echo done > wall.done
