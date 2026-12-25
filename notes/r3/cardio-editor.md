# A15 Editing cardio shows cardio: builder's report

Branch `feature/editing-cardio-shows-cardio`, worktree `/home/user/wt/cardio-editor`, stacked on C8 `feature/one-number-one-meaning` (#733), which brings #695, #724, #727.

**The review's five points are fixed, 25 Dec 09:22 UTC, head `77004a8c`, pushed.** PR text: `/tmp/relay-review/pr/cardio-editor.md` ("Merge #733 first"). My servers are stopped.

## After the review ("merge after fixes")
- **1 Failed save:** the message scrolls into view after it is drawn (`setError` in `WorkoutLoggerScreen.tsx`); it is a `role="alert"`. `messageScrolledTo` is a test helper in `CardioScreen.test.tsx`; the form itself scrolls in a frame. That came too early here after a 422 (found in the walk at 320 px).
- **2 Time text:** `0:90` = 90 s, `:30` = 30 s, `90:00` = 90 min. `1:60:00`, `7:75`, `7:3`, `1:5:00`, `abc` are refused beside the field; the set keeps its old time. Save, tick, exercise tick and Finish go to that field first; corrected, emptied or deleted, they go on. An unattended auto-save uses the old time, so it can't be blocked. The message waits until a press is over: it used to push Finish away from under the mouse, which lost the click.
- **3 Width at 320/344/360/390:** the time needs 54 px and has 57/68/73/83 (before: 41/51/55/64). Way B, the distance on its own line, was dropped: it breaks the MIN/KM heads and adds a line per set. Price: the distance field is 45 instead of 51 px at 320. Still cut with 200 % text.
- **4 Length by hand:** a test fails without `setLengthFollowsCardio(false)` (30 instead of 55).
- **5 Rows** list speed and step rate; PR text corrected, view-only page named.
- **Red first:** every new test was run on the old code (`red-first.log`, `redproof.log`, `red2.log`). Three tests were first red for a wrong reason (wrong button) and were repaired and run red again.
- **Walk:** `walkall.sh` (`walk.mjs`), all steps ok at 320, 344, 390 (`walk.log`), on `2c5302f3`; after it only #727's new commit and one documentation sentence were added.
- **Merged:** #727 `2edf3011`; #733 has nothing new. All refs in `open-refs.txt`, #741 and #742 included: each merges without a conflict.
- **Checks on the final code:** 14 test files, 381 passed (`c5.log`, `c6.log`); tsc, eslint, prettier, build and native typecheck exit code 0.
- **Not repeated:** the save proof over 1,125 sessions, the wrap check and the test merge of all branches together (typecheck and tests there) date from `1a4c00c0`.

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
