> **State, 24 Dec, third round.** Done and pushed, head a3db7e70. Left: nothing. Servers stopped.

# D4. A workout stays editable after merging two of its exercises

Branch `feature/merge-stays-editable`, worktree `/home/user/wt/merge-editable`, from develop (not stacked). Pushed. No PR opened.

## What was wrong
Merging moved a workout's entries to the exercise that stays. A workout that had both then held that exercise twice, and saving it answered "An exercise can only be added once per workout." for good. Phones that still had a workout open with both exercises made the same kind of workout after the merge.

## What changed
- **One entry per exercise** (`repeated_exercises.py`). A merge joins the two entries of a workout: the sets follow each other at the place of the first, with the notes of both, every machine and its machine settings (the first one's value where both have one). Sets keep their ids, so records and links stay. A cardio exercise's two sessions become one: minutes, distance, calories and climb added up, METs and power averaged by time.
- **A superset of only those two ends**; one with a third exercise stays.
- **Every save joins too** (new workout, edit, repeat, auto-save, a retry after a lost answer) instead of refusing. So a workout in progress from before the merge can be finished.
- **Splits and workout types** plan the exercise once, with the sets of both and the rep range of the first that has one.
- **Two that don't fit in one stay two** (over 100 sets, or joined notes over 2,000 characters) and can still be saved.
- Undo: a merge can't be undone today ("This merge cannot be undone.") and still can't.

## What is healed, and what can't be
| Situation | Result |
|---|---|
| Workout already double from an earlier merge | Joined on the first start of the new release, for every account (`repeated_exercise_repair.py`), and on any save. Nothing is lost: all sets, notes and machines stay. |
| Its two cardio sessions | Become one. |
| Backup from before, restored later | Can be edited at once; joined when it is saved or with the next release. |
| Split saved double by an earlier merge | Shown as it is; the workout started from it saves as one. The member can take one entry out of the split. |
| Which sets came from which exercise | Not known any more for old doubles (the merge had already removed the name). Order and notes stay. |

## The repair on the first start
- It runs before the rebuild of records that every new release does, and before the server answers anyone. It asks once per account which workouts hold an exercise twice (0.02 s for all 17 sample accounts) and loads only those.
- **20 workouts per commit.** Worst case, the heavy sample account with all 1,652 workouts doubled by hand (59,904 sets): 3.8 s of processor time in all, the database held 0.25 s of processor time at most at a time (1.5 s by the clock while the machine ran 30 to 40 jobs). Number of sets and total volume unchanged. A normal account has a handful.
- **Safe to interrupt:** a workout is whole before and after its commit. The release's mark is stored only after everything, so the next start goes on with the rest. **Safe to run twice:** the second run finds nothing. Both have a test.

## Old and new versions
Old app, new server: opens and saves any of these workouts. The answer shows the joined exercise. New app, old server: as today. No new field, no migration.

## Rewards
Joining changes no set, day or exercise, so borders, badges and records stay as they are after the merge. (A merge itself lowers the number of different exercises; that was so before.)

## Checks
- `test_repeated_exercises.py` (15 cases, incl. an interrupted and a second repair). The finding's failing test passes. Two existing assertions changed on purpose: `test_exercise_merge.py` expected two entries after such a merge (now one with all sets, same ids); `test_tracker.py` expected 422 for a new workout with one exercise twice (now joined, because a reopened live workout sends exactly that after a merge).
- Related files, all pass (221 cases; tracker, workout_revisions, workout_save_sessions, routines and workout_type_exercises ran before the repair moved to its own file, which none of them touches): exercise_merge, tracker, workout_revisions, workout_save_sessions, derived_data, performance_optimizations, routines, workout_type_exercises, active_workouts, client_versions, workout_auto_save, finished_workout_drafts, set_machines, cardio_records, cardio_zones, machine_photo_merge. `npm run build`, release metadata tests, ruff, prettier clean.
- **Running app** (sample-regular, 390x844): a workout with Lat Pulldown and an own exercise, merged, then Edit and Save. Old build: "An exercise can only be added once per workout." Then the new build was started on a copy of that same broken database: one Lat Pulldown with six sets and both notes, Edit and Save work, the record stays on its set, no page errors.
- **With D3 in one tree:** `test_import_newer_export.py`, `test_repeated_exercises.py` and `test_import_mapping_undo.py` pass (56).
- merge-tree: clean with every open branch except the two release-note lines of `search-sessions` (both bullets stay).

Pictures (`media/merge-editable/`): `workout-saved-before/after-390x844.png` (best pair), `training-merged-workout-before/after-390x844.png`, `workout-edit-before/after-390x844.png`.

## What a reviewer should attack
- A start stopped in the middle of the repair, and a start while an old server still writes (it takes the write lock per batch).
- A server that goes back a version after the repair: the joined workouts are ordinary ones.
- `with_exercises_once` runs before the "was this already saved" comparison, so a retry of a joined workout is recognised.
- Machines: a set without a machine gets its own exercise's only machine when the two had different ones; it never gets the other's.
- `feature/cardio-without-signal` adds figures per exercise by place in the workout; it reads them after the join.

## Draft PR text
**What changed and why.** If you merge two exercises that you did in the same workout, that workout held the exercise twice and could never be saved again. Now its sets, notes and machines are joined in one exercise. Workouts that already have the fault are joined with this update, and a workout that was in progress during a merge can be finished. Splits and workout types plan the exercise once too.

**How it was verified and how to try it.** `python -m pytest backend/tests/test_repeated_exercises.py backend/tests/test_exercise_merge.py`. To try it: log a workout with an exercise of your own and Lat Pulldown, merge yours into Lat Pulldown, then edit and save the workout.

**Risks.** Medium: the first start rewrites workouts that have an exercise twice (only those, 20 at a time, and a stopped start goes on next time). No set, note or photo is dropped. A merge can't be undone, as before.

**Android and iOS.** Suggestion, not tested on Android/iOS: open a workout after such a merge, edit and save it; finish a workout in progress that had both exercises.

Platforms: both (server only)

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01E9xbzckBUghFQX9mwxBQ5W
