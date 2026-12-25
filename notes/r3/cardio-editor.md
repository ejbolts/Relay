# A15 Editing cardio shows cardio: builder's report

Branch `feature/editing-cardio-shows-cardio`, worktree `/home/user/wt/cardio-editor`, stacked on #695 (`3dd8d9e9`). Ports 8395 (mine), 8396 (#695 as "before").

**In progress, 25 Dec 01:15 UTC.** #724 merged in, documents moved: no conflict with any open pull request (`merge-order.py --pairs`). My servers: 8397 (mine), 8396 (#695), 8398 (scratch worktree `cardio-editor-try` = mine + #727 + #711). Port 8395 belongs to another builder now.
**Left:** wrap check again after the layout fixes (`wraps.sh`), `both.mjs 8398` (waiting and refused sessions), save proof (`run-proof.sh 8397 bulk 0 302`, `gen`, `edit`, `single`), pictures (light, dark, 200 %), PR text.

## What can be edited today in a cardio-only session (written down before I changed anything)
- **Per set:** time in minutes, distance, RPE, calories, average heart rate, speed (step rate on a stair climber), incline (only if the name or equipment says treadmill), note, tick, screenshot upload and paste, machine (only with two pinned), order, delete, a new set before, between or after.
- **Per exercise:** note, finish tick, fold, recent history, muscle credits, superset, swap, reorder, remove.
- **Session:** name, date, type, start, end, hours, minutes, workout notes, add exercise, previous and next workout, delete.
- **Not in this editor, before or after:** watts, MET and climb ("Edit metrics" in the exercise's list); the zone (worked out from the heart rate).
- **Never shown but must survive a save:** photos, who it was trained with, reactions, comments, set type, warm-up, failed, target reps, body weight, percentile, partial and assisted reps, rest, pinned machines and settings, superset, created at, session id.
