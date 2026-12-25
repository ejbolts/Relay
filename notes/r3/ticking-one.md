# B10, ticking a set redraws only its exercise (stopped at the usage limit, 25 Dec about 03:25 UTC)

Branch `feature/ticking-one-exercise` (from B2's 754bc55f), pushed, work in progress. Worktree `/home/user/wt/ticking`. My folder `/tmp/relay-review/ticking/` (scripts, logs). No pull request.

## Done
1. **Where the time went on 754bc55f** (`node prof.mjs`, `node wait.mjs`, 4x slowed): the cards were NOT the main cost. Drawing for a tick took about 115 ms; Home, covered by the open workout, was about half of it, the eight cards the rest. The other big part (about 50 ms) is the browser's own restyle and layout, which this branch does not change (about 1,030 elements before and after).
2. **Home behind the workout is drawn after the tap's answer** (96a901ff, `CachedTabPanel.tsx`, no other open branch touches it).
3. **Remembered cards** (87bceb65, new `rememberedCard.tsx`, three added lines and one changed in `WorkoutLoggerScreen.tsx`). It compares every prop by value, also props other branches add; `on…` handlers always call the latest; today's date counts too.
4. **Trial merge** with #712, #730, #727: worktree `/home/user/wt/ticking-trial` (detached, never pushed), no conflict. Every new card prop there is a plain value or an `on…` handler.

## Proven, and with what
- Conflicts: `merge-order.py --only none --pairs feature/ticking-one-exercise`, none with 60 branches.
- `rememberedCard.test.tsx` 12 of 12; the Home test in `liveWorkoutRedraws.test.tsx` passes and fails without the change (`vt.sh`).
- App tests `liveExerciseCards.test.tsx`: 4 of 6 passed in the last run. The other two failed on mistakes in the test itself, were corrected in e57f893a and have NOT run since.
- Types passed for the code in 87bceb65 (`npx tsc -b`), not yet for the corrected tests.
- **Timing, 18 rounds in turns** (`live8.mjs`, time1.log and time2.log, `pairs.py`): tick 633 to 519 ms (8 of 9) and 662 to 576 ms (6 of 9) = **14 of 18, one short of the agreed 15**. Add set 7 of 18, tap a weight 8 of 18, so nothing to claim there. Typing 23 of 36. Do not repeat this until it passes; the call count below is the other proof the rule allows.
- **Exact function calls per action** (`calls.mjs`, V8 call counts, independent of how busy the machine is, median of 5, calls-new-tick-invalid.log): adding a set 176,026 to 89,546; typing a digit 185,352 to 92,150.
- **The tick row of that log is INVALID** (20,571 and 20,964): `sample-new` has empty sets, so the tap opened a set instead of ticking it. The script now checks that sets were really ticked; the run with `sample-regular` was still queued at the stop and was cancelled, so **for the tick itself there is no valid count yet**.
- Script time inside the wait, one pass (w-1-*.log): typing 115 to 44 ms, wait 152 to 75 ms. The old build's tick pass is missing (its time limit ran out in the queue), so the tick has no old/new pair there.

## Not proven yet
No test of the trial merge has finished, no comparison of the cards in a real browser, no check of the ordinary workout on the new build.

## Mistake to know about
Between 02:08 and 02:13 UTC two profile runs went to the `back-one-place` server on 8361, because mine had failed to start there. `sample-heavy` got two extra plans ("Eight 465806" and "Eight 559190", the second one active) and lost any open workout. Reported to the lead at once; nothing repaired. All scripts now refuse a port that is not mine (`own.py`).

## Left, in this order
0. **First, because it decides open or drop:** start the servers (2.), then `/tmp/relay-review/heavy.sh taskset -c 2,3 node calls.mjs sample-regular 8357,8358 > calls.log`. It must say "sets really ticked 5 of 5" for both.
1. Read `t3.log`, `tsc2.log`, `trial.log` in my folder (left on purpose at 03:25: trial running, the other two queued in heavy.sh; wrapper pids 1195, 22016, 22019; they need no server). If they are missing: `bash vt.sh t3.log <files>`, `bash vtt.sh /home/user/wt/ticking-trial trial.log $(cat trial-files.txt)`.
2. Servers: `bash up.sh 8357 /home/user/wt/quick-logger` (old), `bash up.sh 8358 /home/user/wt/ticking` (new; `frontend/dist` is the build of 87bceb65, only a comment changed since).
3. `/tmp/relay-review/heavy.sh taskset -c 2,3 node same.mjs sample-regular`: 20 steps on both builds, every card must read the same after each. Never run so far, expect to correct a label or two.
4. Ordinary workout: `first-start/plain.mjs 8358 sample-blake`.
5. Logger tests on the branch itself (`base-files.txt`), eslint, prettier.
6. Decide with the lead by the count: open it or drop it. Then the release line (after "Quicker live workout"), pr/ticking.md, remove the trial worktree.
