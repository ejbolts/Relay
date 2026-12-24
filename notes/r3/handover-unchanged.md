# Handover: B6 "Nothing unchanged is downloaded twice, or worked out twice"

State at 03:46 UTC, 24 December 2026. B6 was already finished when the pause was asked for. Nothing is half done.

## Done
- Branch `feature/unchanged-stays-on-phone`, one commit 7076c936 on `origin/develop` 6b2d36a1, pushed. Folder `/home/user/wt/unchanged` is clean. No PR opened.
- Report with draft PR text: `/tmp/relay-review/r3/unchanged.md`. Scripts and logs: `/tmp/relay-review/build-unchanged/`.
- No server, timing job or test of mine is running. Ports 8301-8304 are not in use by me.

## Next steps
1. B6: review, then the lead opens the PR.
2. B11 (the list of workouts always answers), mine, not started: no branch or folder yet.
   - Tried-out patch: `/tmp/relay-review/build-imports/one-read.diff` (against `backend/app/tracker.py` of 6b2d36a1): `BEGIN` before the first query in `list_workouts` and `get_workout_snapshot`.
   - Still to do: look for other reads of the same kind, a committed test with the forced merge, a check that the list costs the same, release bullet, docs, report.
   - Only for reads that never save. In a read that also saves (the award pages), a save after somebody else's would be refused at once.
   - B6 matters here: `get_workout_snapshot` runs inside `conditional_read`, which takes its key before the `BEGIN`. Keep that order.

## Exact commands
Tests of B6 (cores 2 and 3; 5 to 10 minutes when the machine is busy):

    cd /home/user/wt/unchanged
    taskset -c 2,3 .venv/bin/python -m pytest -q backend/tests/test_unchanged_answers.py backend/tests/test_read_cache.py
    .venv/bin/ruff check backend && .venv/bin/ruff format --check backend

Measurements, one build at a time through the timing lane (`<root>` is `/home/user/relay-base` or `/home/user/wt/unchanged`):

    cd /tmp/relay-review/build-unchanged
    python3 /home/user/Relay/measure/server/lock.py /home/user/relay-base/.venv/bin/python openings.py <root> prodcal 8303 sample-heavy

Start of B11:

    /home/user/Relay/docs/reviews/2026-12-24-app-review/tools/new-worktree.sh <branch> <folder>
    cd <folder>/backend/app && patch -p0 tracker.py < /tmp/relay-review/build-imports/one-read.diff

Forced merge, before and after (`<checkout>` is the folder to test):

    cd /tmp/relay-review/build-narrow-records/two
    PYTHONDONTWRITEBYTECODE=1 taskset -c 2,3 /home/user/relay-base/.venv/bin/python -W ignore list_race.py <checkout>

## Unverified
- B6: the native app was not run, only read in code. The full test suites were not run (AGENTS.md). Timings are single runs on a busy machine. The new-day case was measured by moving the date inside the process, not over a real midnight.
- `reopen.mjs` calls `restartable.py` in my scratch folder; if that is gone, change the path to the copy beside it.
- B11: the patch was only run against the forced merge (base 500 three times, patched 200 three times). No other tests, no timing. Applying it with the `patch` line above was not tried.
