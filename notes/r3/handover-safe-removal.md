# Handover: A1 safe exercise removal (branch feature/safe-exercise-removal, worktree /home/user/wt/safe-removal, not pushed)
Done: code, tests, release bullet, technical reference, PARITY bullet; 3 commits, last 946e0979. Fault reproduced on base online and offline (POST 422).
Checked in the running app (scripts and logs in /tmp/relay-review/safe-removal/): pair online, pair and trio offline, trio online, lost answer, old draft with a lone key, two phones, editing an old workout, Undo after removal and swap; 27 sizes; screenshots in /tmp/relay-review/media/safe-removal/.
Tests: tsc, ruff, backend related files passed. Vitest 16 files: 389 of 395; the 6 failures passed when rerun (5 after the fixture edit below, 1 with its 30 s limit raised temporarily). Mobile: typecheck passed; 415 of 420, 3 failures are the same on base, 2 passed when run alone.
Not done: a usable tick/add-set benchmark; the 404 on sample-edge checked on base; the report r3/safe-removal.md with the PR text.
Next step: start both servers (tools/serve.sh, taskset -c 2,3), find out why bench.mjs keeps only 1-4 of its samples (non-JSON lines in bench-*.log), run base/mine taking turns with bash bench.sh, then write the report.
Distrust: every bench-*.log so far. 1-4 samples a run, fixed-work differs 3.4x between runs; some tick figures for mine are higher, so "no slowdown" is NOT shown.
Distrust: early Undo misses at 390x844 and 360x780 are put down to the script clicking a button that had just gone; that was never caught directly. 15 of 15 clicks on a present button worked, and later runs too.
Review: existing test helper expiredSuggestions in AppWorkoutRecovery.test.tsx now sets supersetKey null (it held a superset of one by accident); assertions unchanged.
Existing limit: saving an edit of an old workout offline shows "Failed to fetch"; the edit stays open and saved once online. Not queued, not changed here.
Stopped my own bench, browser and servers 8277/8278 by pid. Earlier I once used pkill -f on batch1.sh and "fault.mjs 8278"; pgrep just before listed only my processes.
