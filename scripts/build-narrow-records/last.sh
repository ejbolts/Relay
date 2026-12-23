cd /home/user/wt/narrow-records; R=/tmp/relay-review/build-narrow-records
.venv/bin/python $R/mutate.py > $R/mutate-final.log 2>&1
cp $R/sweep_test.py backend/tests/test_zz_sweep.py; .venv/bin/python -m pytest backend/tests/test_zz_sweep.py -q -k random > $R/sweep-final.log 2>&1; echo "exit $?" >> $R/sweep-final.log; rm backend/tests/test_zz_sweep.py
