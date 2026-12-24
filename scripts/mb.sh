L=/home/user/wt/measure-bytes/measure; PY=/home/user/Relay/.venv/bin/python
for v in /home/user/relay-base /home/user/wt/measure-bytes; do
 timeout 280 taskset -c 2,3 $PY $L/serve.py --root /home/user/relay-base --cap none --port 8391 -- node $v/measure/web/open.mjs --app 8391 --link 4g --visit back --runs 1 --label $(basename $v)-back 2>/tmp/mb.err | tail -1 | cut -c1-700; tail -2 /tmp/mb.err | cut -c1-300
 timeout 280 taskset -c 2,3 $PY $L/serve.py --root /home/user/relay-base --cap none --port 8391 -- node $v/measure/web/smooth.mjs --app 8391 --runs 1 --label $(basename $v)-tabs 2>/tmp/mb.err | tail -1 | cut -c1-500; tail -2 /tmp/mb.err | cut -c1-300
 timeout 280 taskset -c 2,3 $PY $L/serve.py --root /home/user/relay-base --cap none --port 8391 -- node $v/measure/web/flaky.mjs --app 8391 --runs 1 --seed 1000 --label $(basename $v)-flaky 2>/tmp/mb.err | tail -1 | cut -c1-500; tail -2 /tmp/mb.err | cut -c1-300
done
