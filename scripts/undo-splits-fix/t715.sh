cd /tmp/relay-review/undo-splits-fix/m715
RELAY_SLOTS=4 /tmp/relay-review/heavy.sh .venv/bin/python -m pytest -q backend/tests/test_import_mapping_undo.py backend/tests/test_exercise_goes_during_save.py backend/tests/test_import_newer_export.py backend/tests/test_import_histories.py backend/tests/test_import_restored_sessions.py backend/tests/test_csv_import_safety.py > ../t715.log 2>&1; echo "exit $?" >> ../t715.log
grep -E "passed|failed|^exit|^FAILED" ../t715.log | cut -c1-200
