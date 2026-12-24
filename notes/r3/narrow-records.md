# B7. Only the exercise that changed is worked out again

Branch `feature/narrow-record-rebuilds`, worktree `/home/user/wt/narrow-records`, three commits on `origin/develop` 6b2d36a1. Pushed (14011f07).

## What changed
- `backend/app/tracker.py`
  - Cardio save (`POST /api/cardio`) and cardio figures (`PATCH .../metrics`) rebuild only the session's exercise.
  - Calories (`PATCH .../calories`) rebuild nothing: no record reads calories.
  - Machine photo merge and delete rebuild only that machine's exercise.
  - `GET /api/personal-records` with an exercise or a workout replays only the exercises asked for.
  - Bug found on the way, present on `develop`: deleting a *reference* machine that no workout uses ends the weight conversion but left the stored records on the old conversion until the next full rebuild. Any cardio save used to repair that by accident; since it no longer does, the delete now rebuilds that exercise itself.
- `backend/app/training_metrics.py`: docstring only.
- `backend/tests/test_scoped_records.py`: new.
- `frontend/release.json`, `docs/RELEASE-NOTES.md`: one bullet after "Cardio in Training".
- Still full rebuilds: unit switch, weigh-ins, weigh-in CSV, imports and undo, archive, exercise merge and edit, weight mapping, sample data. The import functions are untouched.

## Timings
Server CPU per request (ms), median (range), 7 rounds, base and branch taking turns through the timing lane. Load average was about 35, so treat them as relative.

| | heavy, base | heavy, branch | regular, base | regular, branch |
| --- | --- | --- | --- | --- |
| Save a cardio session | 507 (378-590) | 19 (17-29) | 30 (27-32) | 14 (14-15) |
| Change its distance | 534 (512-586) | 23 (21-28) | 34 (33-55) | 19 (16-150) |
| Change its calories | 512 (499-556) | 15 (14-18) | 32 (31-35) | 14 (13-15) |
| One exercise's records | 404 (281-481) | 45 (43-163) | 14 (14-21) | 10 (8-10) |
| One workout's records | 25 (24-30) | 15 (13-20) | 14 (13-17) | 12 (11-13) |

In every round both builds gave the same reads, and the same whole list after all the changes (1,409 and 147 records).

**Correction to CHANGES.md:** neither app asks for one exercise's records. Both read the whole list, and opening an exercise asks for `/api/progress/{id}`. So "opening an exercise answers sooner" is not something a user will notice from this change; that row only helps API clients. The release bullet therefore speaks of cardio only.

## Tests
- Random test: 6 fixed seeds. Per seed 15-35 workouts, merged and converted machines, kg or lb, blocks, fresh starts, weigh-ins, bodyweight and assisted lifts, cardio inside strength workouts, identical saved times. Then 12 changes through the API, each compared with a full rebuild, then reads of one exercise, one workout and both. It fails if a kind of change never moves a record, or a scope holds 10 records or fewer. 4.4 s in the timing lane at load 41.
- Wider sweep, run once, not committed: 50 other seeds, no difference. An earlier version of the test ran 120 more, no difference.
- Photo delete: two tests in which the deletion creates a record (converted machine; unused reference machine).
- Broken on purpose, one at a time (`mutate.py`, `mutate-final.log`): 9 of 9 caught. 8 by the random test, including one exercise dropped from every narrow replay, from one workout's read and from a workout delete. The ninth (unused reference machine) only by the photo-delete test.
- Weak spot found while doing that: with one delete per seed, a workout delete that forgets one exercise was caught in one full run and missed in the next (which exercise it forgets is random). With four deletes per seed it was caught 9 times out of 9 (`deletes.log` and `mutate-final.log`).
- Related backend tests: 14 files on the same application code, plus the cardio energy, training revision, read cache, conditional awards and tracker files: no failures. `ruff check` and `ruff format --check` on `backend`: clean. Four release-notes Vitest files (24 tests) pass; `npm run build` passed before the last wording change to the release bullet.

## Checked in the running app
`sample-heavy`, 390x844, base and branch: logged a 14 km run, same five records in the popup, opened Running, shortened the run (records 1395 to 1391), deleted it (1390). Same numbers on both, no console errors. Only this size and light mode: nothing visible changes. The sample accounts hold no cardio logged as workouts, so a first run was added as the baseline.
Screenshots: `/tmp/relay-review/media/narrow-records/`. Scripts and logs: `/tmp/relay-review/build-narrow-records/`.

## Known gaps
- After a cardio save the web app also reads the whole record list again, once or twice. That is a full replay and unchanged here, so the screen gains less than the save does.
- `PUT /api/exercises/{id}/weight-mapping` still rebuilds everything for one exercise. The same step would fit; not in the brief, so left.
- Not tested: a small server, the native app. The repository has no Python type checker.

## Draft PR text
**What changed and why.** Saving a cardio session worked out every record of every exercise again: about half a second of server time with five years of training. An exercise's records depend only on its own sets, which workout saves already use. Cardio saves, cardio figures, machine merges and deletes, and reads of one exercise's or workout's records now do the same. Changing calories rebuilds nothing. It also fixes stale records after deleting a reference machine that no workout uses.

**How it was verified and how to try it.** Seeded random histories compare each narrow path with a full rebuild (`python -m pytest backend/tests/test_scoped_records.py`). To try it: log two runs in Training > Sessions > Log cardio, the second one longer; the records popup shows as before.

**Risks.** A record missed by a narrow rebuild would stay wrong until that exercise is saved again or a full rebuild runs (unit switch, import, new release). The random test is there to catch that.

**Android and iOS.** Suggestion, not tested on Android/iOS: log a run in the app and check its records.

**No media:** nothing visible changes.

Platforms: both (server only)

## Fix after review (14011f07)
- Must-fix: `PATCH /api/cardio/{id}/metrics` now takes the write lock before its first read (`lock_before_reading`). Same line in cardio save, workout delete, machine merge and machine delete. Workout edit (also used by auto-save) reads the replaced exercises again after its revision has advanced.
- Cardio save had right records before, but failed with a 500 (nothing saved) when the merge landed just before its insert, on develop too. It is now saved to the merged exercise.
- No change needed: new workout save (resolves exercises inside the lock), editing or deleting cardio that has no workout (touches no records), calories.
- Tests: 8 forced orders. The other device's request runs right before this one's first write. Undoing each of the 6 places in turn fails its own test (`two/mutate_lock.py`, `two/mutate_lock.log`).
- Two devices on a real server with merges (`two/hammer.py ... merge`): before the fix 40 rounds, 2 with wrong records, 17 answers of 500 (12 cardio saves, 5 lists). After: 60 rounds, 0 wrong, no 500. develop: 40 rounds, 0 wrong, 16 answers of 500.
- The answer that was not JSON: a 500 "Internal Server Error" (plain text) from `GET /api/workouts`. The list is read in several queries; a merge saved between the workouts query and the exercises query leaves a movement whose exercise is gone, and the response fails validation. The next read is right. Forced on develop and on this branch, same result, also for `/api/workouts/snapshot` (`two/list_race.py`). Not caused by this branch and NOT fixed here.
- `race.py` holds the first request until the other has answered, which can no longer happen once the lock is taken first: the other request waits 8 s and gets a 500 there. Records are right in all five cases.
