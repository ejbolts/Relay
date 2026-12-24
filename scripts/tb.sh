cd /tmp; PY=/home/user/Relay/.venv/bin/python
for v in /home/user/relay-base /home/user/wt/measure-bytes; do timeout 200 taskset -c 2,3 $PY /home/user/wt/measure-bytes/measure/serve.py --root /home/user/relay-base --cap none --port 8392 -- node /tmp/relay-review/total-bytes.mjs $v/measure/web 8392 2>&1 | grep '^{'; done
