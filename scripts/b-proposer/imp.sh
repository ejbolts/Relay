cd /tmp/relay-review/b-proposer
L="python3 /home/user/Relay/measure/server/lock.py"
PY=/home/user/Relay/.venv/bin/python
for r in /home/user/relay-base /home/user/wt/b-proposer; do echo "== $r"; ROOT=$r $L $PY importblock.py none 8223 365; ROOT=$r $L $PY importblock.py prodcal 8223 90; done
