# Review of B7, narrow record rebuilds

Branch `feature/narrow-record-rebuilds` at 14011f07, base 6b2d36a1. I did not change the branch.

**Verdict: merge.** My earlier must-fix (a cardio edit leaving wrong records while another device merges the exercise) is
fixed, and so are the same orders in five other paths. No must-fix or should-fix is left. CI is still the full gate.

## The write lock (`lock_before_reading`)
- **Length:** shorter than base where it matters. CPU ms while the lock is held, median of 6, two rounds, base and branch
  taking turns. Run on a busy machine outside the timing lane, so relative only:

  | | heavy, base | heavy, branch | regular, base | regular, branch |
  | --- | --- | --- | --- | --- |
  | Save cardio | 652 / 624 | 19 / 13 | 25 / 26 | 13 / 10 |
  | Cardio figures | 650 / 568 | 24 / 16 | 23 / 26 | 21 / 13 |
  | Delete a workout | 60 / 56 | 91 / 61 | 12 / 13 | 28 / 19 |

  Deleting a workout holds it a little longer, because the workout is now loaded inside it. Against the 8 s other saves
  wait, that does not matter, on a small server either. Machine merge and delete not measured.
- **Deadlock:** none that I can see. There is one lock per database, and nothing inside these changes writes through a
  second connection. Sign-in commits first, so `BEGIN IMMEDIATE` never lands inside an open transaction.
- **Time-out:** same 8 s wait as before. Difference: a request that ends in 404 or 409 now also waits its turn.

## What I ran
1. **Random sequences** (`seq.py`, two processes, about 10 minutes, then 6 more on machines and merges): 855 steps through
   the API over 21 accounts, each compared with a full rebuild: 0 differences. 1,811 reads by exercise, workout or both,
   merged and unknown ids included: same rows, fields and order as the base's own function, directly and over HTTP.
   With a rebuild removed on purpose it notices cardio save, cardio figures and machine merge, but **not** machine delete
   (deletions rarely moved a record). For that, rely on the next item and the builder's photo tests.
2. **Every narrow change against 12 changes from another device** (`matrix.py`), the second landing just before the first
   takes the lock, and earlier too where it still reads first. Branch: 0 stale in 75 cases for edit, delete and the machine
   changes; also 0 for cardio, calories and new workouts (that run stopped later on a fault in my script, so no count).
   Conversion, weigh-in and equipment as the first change: 33 cases, 0 stale. The commit before the fix: 5 stale in 45. Base: 1 in 43
   (deleting a workout while its exercise is merged), so the branch also mends an older fault.
3. **Two devices, real servers, with merges** (`hammer.py`): branch 30 rounds, 0 wrong, no 500. Base 15 rounds, 0 wrong,
   5 cardio saves answered 500.
4. **Do the tests fail without the change?** Yes. With the base's `tracker.py`, 8 fail; with the one before the fix, 7 of the 8
   two-device tests fail (saving a new workout was already right). The random-history test passes on the base, as it should. On the branch
   `test_scoped_records.py` and `test_exercise_merge.py` pass; `ruff` is clean for the two changed files.

## Which change triggers which rebuild
- **Only its exercises:** workout save, edit, delete, auto-save (as on base); cardio save; cardio figures; machine merge, delete.
- **Everything:** unit, weigh-in CSV, import, undo, archive restore, exercise merge, rename or equipment, weight mapping,
  sample data, first start of a new release. Weigh-in save and delete refresh what they reach.
- **Nothing, rightly:** calories, cardio without a workout, hiding, favourites, captions, photo upload, blocks, fresh starts.
- The full rebuild on a cardio save did hide one missing one: deleting a reference machine no workout uses. Fixed here. I found no other.

## Optional, none blocking
- Already on `develop`, for a change of its own: a 500 when a workout is edited, or its calories changed, at the moment
  another device edits it or changes its machines. Nothing wrong is stored.
- `PUT .../weight-mapping` could be narrowed the same way.

## Repo rules
API unchanged, no test weakened, release bullet in place, no PARITY line needed. The code is simple.

## Not done
- Exercise deletion: the app has no such request (only undoing an import removes one, covered). Nor can a merge be undone.
- Not opened in a browser, not tried on a really small server or the native app.
- `matrix.py` hung once on the older code and finished when repeated. Cause not found; not seen on the branch.
- Scripts and logs: `/tmp/relay-review/rev-narrow-records/`.
