# A15 Editing cardio shows cardio: builder's report

Branch `feature/editing-cardio-shows-cardio`, worktree `/home/user/wt/cardio-editor`, stacked on C8 `feature/one-number-one-meaning` (#733), which brings #695, #724, #727.

**Ready for review, 25 Dec 06:55 UTC, head `1a4c00c0`, pushed.** PR text: `/tmp/relay-review/pr/cardio-editor.md` ("Merge #733 first"). My servers are stopped, both scratch worktrees removed.

## Proof (scripts in `/tmp/relay-review/cardio-editor/`)
- **Save proof, untouched:** `run-proof.sh 8397 bulk 0 280` and `run-proof.sh 8396 bulk 180 302`: the values of all 1,125 sample cardio sessions, 0 differences (`p-bulk2.jsonl`, `p-bulk3.jsonl`). `gen 0 80`: 80 of 80 (`p-gen2.jsonl`).
- **Three things a save changes that are not mine.** Shown on #733's own build with `prove-raw.mjs 8396 gen 9|18|45`: superset ids are renewed, a missing length is filled with the cardio's time (`workoutFinish.ts`, on develop too), a length of 0 becomes unknown (#724).
- **One field changed:** `edit 0 80`, 80 of 80; I read which paths changed: the field, what the server works out from it, and the three above.
- **Photo and training partner:** `shared.mjs 8397`, 92 values. **Watts, METs, climb, waiting and refused:** `both.mjs`.
- **Wrap check** against #733: 100 % at six widths with `--touch`: 0 new, 7 fixed (`wrap-new`). Real 200 %: 17 new, 32 fixed (`wrap200-new`). The 17 are screenshot buttons and "110 kcal" on two lines at 320 px (cut before), and the "Duration hours" label touching the previous-workout arrow by 4 px at 320 px, because the card above it is shorter now.
- **Tests:** 29 files, 514 passed; after the last commits (styles and one test mock) 4 files, 43 passed. tsc, eslint, build: exit code 0, read directly.
- **All 62 open branches and C4 (`finish-says-what-you-did`)** merge with mine without a conflict, also all together. That combination failed 5 of my tests: `warn-before-reward-loss` saves risky edits through `updateWorkoutUnlessAwardsLost`, which my mock didn't have. The app was right, the mock now covers both. tsc and the editor's tests pass there.

## What a reviewer should attack
1. `lengthFollowsCardio` in `WorkoutLoggerScreen.tsx`: change the time, then the length by hand, then start and end time, in every order.
2. A single entry becoming several and back: "Add set" in the ⋮ menu, delete a set, untick, reorder, swap the exercise, add a strength exercise and remove it again.
3. Emptied fields: `kept` in `cardioSetFields` must keep the box while typing; units and rounding of the typed time (`7:30`, `7.5`, `1:05:00`, nonsense, 0).
4. The live logger shares `CardioTimeInput` and the row texts: a cardio set in a running workout.

## Not done
- `prove2.mjs … single` (sessions created by the cardio form itself) didn't run on the final build; `both.mjs` covers one such session with every value.
- Nothing tried on a real phone.

## What can be edited today in a cardio-only session (written down before I changed anything)
- **Per set:** time in minutes, distance, RPE, calories, average heart rate, speed (step rate on a stair climber), incline (only if the name or equipment says treadmill), note, tick, screenshot upload and paste, machine (only with two pinned), order, delete, a new set before, between or after.
- **Per exercise:** note, finish tick, fold, recent history, muscle credits, superset, swap, reorder, remove.
- **Session:** name, date, type, start, end, hours, minutes, workout notes, add exercise, previous and next workout, delete.
- **Not in this editor, before or after:** watts, MET and climb ("Edit metrics" in the exercise's list); the zone (worked out from the heart rate).
- **Never shown but must survive a save:** photos, who it was trained with, reactions, comments, set type, warm-up, failed, target reps, body weight, percentile, partial and assisted reps, rest, pinned machines and settings, superset, created at, session id.
