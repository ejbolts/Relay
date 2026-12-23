# Review of B7, narrow record rebuilds. UNFINISHED (paused for the usage limit)

Branch `feature/narrow-record-rebuilds` at a8cb9396, base 6b2d36a1. Branch not changed.
**Provisional verdict: merge after fixes** (one must-fix so far). Not final: the main random run was stopped before it reported.

## Found
1. **Must-fix. A cardio edit can leave wrong records for good when another device merges the exercise at the same moment.**
   Reproduced on the branch; correct on the base (which rebuilt everything).
   - `PATCH /api/cardio/{id}/metrics` (`backend/app/tracker.py`, `update_cardio_metrics` and
     `sync_cardio_session_metrics_to_workout_sets`) reads the workout before it takes the write lock and returns
     `movement.exercise_id` from memory. If `POST /api/exercises/{id}/merge` commits in between, the sets now belong to
     the target exercise, but the old id is rebuilt: nothing is replayed and the target keeps its old records.
   - Both requests answer 200. Stored: distance 6.0; a full rebuild gives 9.0 (pace records wrong too).
   - Reproduce: `python race.py <checkout>`, first case, in `/tmp/relay-review/rev-narrow-records/`. It forces the order;
     in real use the window is milliseconds, on two devices.
   - Suggested fix, NOT tried: read the movement's exercise id from the database after `advance_workout_revision`
     (which takes the lock), and add this case as a test.

## Forced two-device orders that gave the same result on branch and base (race.py)
- Cardio save while the exercise is merged (422, records right), while the unit switches, and while a lift is saved.
- Cardio figures while the workout moves to another exercise: records right, but the request answers 500 on both. Already on `develop`.

## Read in the code (not all of it run)
- Rebuilds, by trigger. Narrow: workout save, edit, delete and auto-save (already so on base); cardio save; cardio figures;
  machine merge and delete. Full: unit switch, weigh-in CSV, workout import and undo, archive restore, exercise merge,
  exercise name or equipment change, weight mapping, sample data, start of a new release. Weigh-in save and delete use
  `refresh_records_after_weigh_in`. None: calories, standalone cardio, hiding, favourites, captions, photo upload, blocks.
- I found no other change to a record's inputs that lacks a rebuild and was hidden by the full rebuild on a cardio save,
  beyond the unused reference machine the builder fixed. From reading; the random run was to confirm it.
- Calories are not among the columns the replay reads, so no rebuild there is right.
- Order of workouts with the same date and saved time: SQLite uses the same index for the full and the narrow query, and
  the order matched for the largest sample account (661 of 1,652 workouts). The sample data has no such ties.
- Same kind of race already on `develop`, from reading only: deleting a workout, or a machine, while its exercise is merged.
- Release bullet and version: in the right place, no version bump needed.

## Own random test (`seq.py`)
About 45 kinds of real API calls; after each, stored rows against a full rebuild, plus reads against the base's own function
and over HTTP. Two short trial runs finished: 99 checked steps, 493 reads, no difference. That is thin: few steps moved a
record, and most exercise merges were refused for unequal equipment in the first.
The large run (4 x 14 seeds x 90 steps) was STOPPED and gave no result: do not count it.

## Still to do
1. Run `seq.py` in full, and check that it catches a rebuild removed on purpose.
2. `hammer.py` (two devices, real servers on 8687 and 8688, with and without merges): no result. The base run was stopped.
   The branch run had already crashed by itself: a request got an answer that was not JSON. Cause not looked into (my
   script, load, or a server error); see `ham-branch.log`, and check it before trusting this path.
3. Builder's tests against the base's `tracker.py` (copy in `mut/onbase`): stopped, no result. So whether they fail without the change is unconfirmed.
4. Try the suggested fix in a copy and rerun `race.py`.
5. Reads with merged ids: covered by `seq.py`, only lightly so far.
6. Not opened in a browser.
