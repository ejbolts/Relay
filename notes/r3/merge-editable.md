> **State, 24 Dec 12:09 UTC: work in progress, not ready for review.** Built and pushed: merge, saves, splits, cardio, heal on the first start, docs, release line.
> Test run before the last two commits: 192 of 194 pass in 16 files, incl. the finding's failing test. The two failures: `test_tracker.py` (422 for a repeated exercise; assertion changed since, not rerun) and the records assertion in my first new test (no record of type "weight" found; look up the record type's name, `test_repeated_exercises.py` line ~105).
> **Not run yet:** the heal on the first start and its test.
> Left, in this order: (1) correct that assertion; (2) run `test_repeated_exercises.py test_exercise_merge.py test_tracker.py test_derived_data.py test_performance_optimizations.py test_routines.py`; (3) `npm run build` in `frontend/`; (4) browser: `/tmp/relay-review/merge-editable/shot.mjs <port> before|after 390x844` with serve.sh on 8370 (relay-base) and 8369; (5) fill in PYTESTLINE, BROWSERLINE and PICTURES below; (6) try D3 and D4 merged together (`test_import_newer_export.py` + `test_repeated_exercises.py`).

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
| Workout already double from an earlier merge | Joined on the first start of the new release, for every account (with the rebuild of records that each release does), and again on any save. Nothing is lost: all sets, notes and machines stay. |
| Its two cardio sessions | Become one. |
| Backup from before, restored later | Can be edited at once; joined when it is saved or with the next release. |
| Split saved double by an earlier merge | Shown as it is; the workout started from it saves as one. The member can take one entry out of the split. |
| Which sets came from which exercise | Not known any more for old doubles (the merge had already removed the name). Order and notes stay. |

## Old and new versions
Old app, new server: opens and saves any of these workouts. The answer shows the joined exercise. New app, old server: as today. No new field, no migration.

## Rewards
Joining changes no set, day or exercise, so borders, badges and records stay as they are after the merge. (A merge itself lowers the number of different exercises; that was so before.)

## Checks
- `test_repeated_exercises.py` (16 cases). The finding's failing test passes. Two existing assertions changed on purpose: `test_exercise_merge.py` expected two entries after such a merge (now one with all sets, same ids); `test_tracker.py` expected 422 for a new workout with one exercise twice (now joined, because a reopened live workout sends exactly that after a merge).
- PYTESTLINE
- BROWSERLINE
- merge-tree: clean with every open branch of this review except two trivial lines in the release notes (`search-sessions`, both bullets stay).

Pictures (`media/merge-editable/`): PICTURES

## What a reviewer should attack
- The heal on the first start: one grouped query per account; only workouts with a repeat are loaded.
- `with_exercises_once` runs before the "was this already saved" comparison, so a retry of a joined workout is recognised.
- Machines: a set without a machine gets its own exercise's only machine when the two had different ones; it never gets the other's.
- `feature/cardio-without-signal` adds figures per exercise by place in the workout; it reads them after the join.

## Draft PR text
**What changed and why.** If you merge two exercises that you did in the same workout, that workout held the exercise twice and could never be saved again. Now its sets, notes and machines are joined in one exercise. Workouts that already have the fault are joined with this update, and a workout that was in progress during a merge can be finished. Splits and workout types plan the exercise once too.

**How it was verified and how to try it.** `python -m pytest backend/tests/test_repeated_exercises.py backend/tests/test_exercise_merge.py`. To try it: log a workout with an exercise of your own and Lat Pulldown, merge yours into Lat Pulldown, then edit and save the workout.

**Risks.** Medium: the first start rewrites workouts that have an exercise twice (only those). No set, note or photo is dropped. A merge can't be undone, as before.

**Android and iOS.** Suggestion, not tested on Android/iOS: open a workout after such a merge, edit and save it; finish a workout in progress that had both exercises.

Platforms: both (server only)

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01E9xbzckBUghFQX9mwxBQ5W
