# Review E3 "Deleting an account leaves no photo behind"

Branch `feature/no-photo-left-behind` at 31b73c0c, against #714 (88035e91). The diff holds only this change (8 files).

## Verdict: merge after fixes
One small fix. The main fault is real and solved; I found no way to lose a photo that still exists.

## Findings
1. **should-fix: a photo deleted before its small copy is begun still answers 500, not "not found".**
   `backend/app/photo_variants.py`, `_made_on_request`: the new check runs only after a copy was written. If the photo goes earlier (the view still waits for a copy slot), the `except … OSError` returns the missing photo: 500, "File at path … does not exist".
   - Reproduce: `rev-photos/gone.py 8432`. Opens 10 older photos at once and deletes them, 5 times: 31x 200, 12x 404, **7x 500**.
   - #714 does the same, so it is old, and no file stays behind. But the pull request says "the answer is 'not found'".
   - Fix: before `return source` in that `except`, `if not source.is_file(): raise api_error(404, …)`. Tried in a scratch copy: 0x 500. Needs a test (see `test_photo_gone_before_the_copy_is_begun` in `rev-photos/test_rev_attack.py`).
2. **optional: `delete_sample_data` (tracker.py:3797) takes the lock before it loads the workouts.** No difference with 4 workouts (the app creates 5). With 1,650 marked by hand, others waited 14 s instead of 1.3 s. Locking after the `db.delete` loops would avoid it.
3. **optional, pull request text:**
   - "Each test also checks that a friend's photos are all still there" is not true for the three small-copy tests; they look only for leftover copies.
   - Risks: a server stopped between saving a delete and removing the files also leaves them (as before; not tried).
4. **optional: release note.** True and understandable, but few members would ever notice.

## Tested and fine
- **Locks.** sample-heavy's account, warmed up, three runs each, busy machine: lock held 0.39-0.73 s here, 0.39-0.46 s on #714; longest other save 0.43-0.76 s against 0.43-0.54 s. The first delete after a start: about 0.3 s longer. Files are removed and Google is asked after the commit. No nested BEGIN, no "database is locked".
- **Real server**, 6 members on two devices each, 45 s of random photo work, sample-heavy deleted in between: #714 left 16 files without a photo, this branch 0. No photo without its file on either.
- **Failures:** a failing commit keeps files and rows. A busy database answers 503 after 8 s; the new file goes, the old one stays (all three uploads).
- **Account deleted during a restore** (while photos are prepared, during the safety copy) or during `backup-account`: no row, photo or backup file left.
- **Ordinary paths** over HTTP: add, replace, view, remove; full backup downloaded and restored; three first views at once of each restored photo, all 200; a workout with a photo deleted; another member's 40 photos still open.
- **Shared files:** names are random and unique, and a restore gives new ones. Undo only delays the request (read).
- **Offline worker** keeps no server pictures; the 404 has no cache header.
- **Tests:** 83 green (new file and YouTube). 11 of the 18 red on #714, as claimed. Each of 8 parts taken out turns 1 to 4 tests red. No sleeps or threads, no test weakened.
- **Merge:** `merge-order.py --pairs` names no conflict. With 26 open branches merged (#683 too): 32 photo tests green, also the machine-merge case that this branch alone leaves open, as its text says.
- **Rules:** no migration or changed field; ruff clean; notes parse.

## Not checked
No browser run (no screen changes), no tests on develop, not the 406 related tests.
