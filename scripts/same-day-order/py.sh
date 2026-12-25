#!/bin/bash
cd /home/user/wt/same-day-order; O=/tmp/relay-review/same-day-order; H=/tmp/relay-review/heavy.sh; export RELAY_SLOTS=4
$H .venv/bin/python -m pytest -q backend/tests/test_workout_order.py backend/tests/test_tracker.py backend/tests/test_sharing.py >$O/py1.txt 2>&1; echo "exit $?" >>$O/py1.txt
$H .venv/bin/python -m pytest -q $(cd /home/user/wt/same-day-order; grep -lE "baselines|/api/progress|/timeline|/friends|heatmap|machine-photos|personal-records|consistency" backend/tests/test_*.py | grep -vE 'test_(tracker|sharing|workout_order)\.py') >$O/py2.txt 2>&1; echo "exit $?" >>$O/py2.txt
python3 -m unittest .github/scripts/test_select_checks.py >$O/sel.txt 2>&1; echo "exit $?" >>$O/sel.txt
