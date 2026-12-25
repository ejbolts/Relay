# A15 Editing cardio shows cardio: builder's report

Branch `feature/editing-cardio-shows-cardio`, worktree `/home/user/wt/cardio-editor`, stacked on C8 `feature/one-number-one-meaning` (#733), which brings #695, #724, #727.

**In progress, 25 Dec 03:15 UTC. All code is committed and pushed.** C8 merged in: its counts stay, the cardio figures replace them only for a session that is all cardio.
**Done:** typecheck and lint after the merge; 38 own tests after the merge; 441 related tests before it; waiting and refused sessions (`both.mjs`); 240 of 1,125 sample sessions saved untouched without a difference (earlier build, same save code).
**Running:** `first.sh` (build, server 8397, 29 related test files, log `first.log`) and `rest.sh` (pictures, wrap check at 100 and 200 %, save proof, log `rest.log`), in `/tmp/relay-review/cardio-editor/`.
**Left:** put the numbers into `pr/cardio-editor.md` (marked @@…@@), look at the pictures, stop servers 8396 and 8397 with `down.sh`, `git worktree remove /home/user/wt/cardio-editor-try`.

## What can be edited today in a cardio-only session (written down before I changed anything)
- **Per set:** time in minutes, distance, RPE, calories, average heart rate, speed (step rate on a stair climber), incline (only if the name or equipment says treadmill), note, tick, screenshot upload and paste, machine (only with two pinned), order, delete, a new set before, between or after.
- **Per exercise:** note, finish tick, fold, recent history, muscle credits, superset, swap, reorder, remove.
- **Session:** name, date, type, start, end, hours, minutes, workout notes, add exercise, previous and next workout, delete.
- **Not in this editor, before or after:** watts, MET and climb ("Edit metrics" in the exercise's list); the zone (worked out from the heart rate).
- **Never shown but must survive a save:** photos, who it was trained with, reactions, comments, set type, warm-up, failed, target reps, body weight, percentile, partial and assisted reps, rest, pinned machines and settings, superset, created at, session id.
