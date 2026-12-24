# Review of the sign-up fix, round 2: #691 (28ce496c), #697 (94f51a69), #707 (ab45f90a)
Independent reviewer, 24 Dec. Finished 15:05 UTC. The verdict is at the end.
Scripts and logs: /tmp/relay-review/review-691/ (not in git).

## Findings (as found)

### A. After the commit: a sign-up answered with an error although the account exists (should-fix, small)
`register` (accounts.py, end of `register`) still reads the database after the only commit: `user_to_read` → `load_runtime_settings` and `pinned_badges`.
If that read fails, the answer is 503/500, the account is stored, and the same sign-up again answers 409 `username_taken`. The same happens if the
live notice sent by the commit hook (tracker.py L286) raises. Smallest fix: build the answer before the commit.
Shown by backend/tests/test_review_signup.py (copy: /tmp/relay-review/review-691/test_review_signup.py): refusing the statement after the commit (`SELECT server_settings`, number 19 of 20
without samples, 53 of 54 with) leaves the account. A read cannot be "locked" by another save in WAL mode, so this is rare in practice.

### B. The fix arrived intact in #697 and #707 (fine)
`git diff 36fb922d..28ce496c`, `a061f19e..94f51a69` and `ffc31e70..ab45f90a` have the same added and removed lines (same md5). GitHub: all four
checks green on 28ce496c, 94f51a69 and ab45f90a; all three mergeable into develop.

### C. A COMMIT that itself fails leaves the refused save inside the pool, and the next member's save stores it (older than this PR, optional)
SQLAlchemy 2.1.10 gives a connection back without a roll-back after `commit()` fails. /tmp/relay-review/review-691/commit_fail.py: the refused row is
stored by the next session's commit. With write-ahead logging (the normal mode) COMMIT cannot be refused as busy, so this only matters while
"Could not switch the database to write-ahead logging yet" (database.py) is in effect. Every save has it, on develop too; not a reason to hold #691.

### D. Lock hold, measured (timing lane, probe.py, 20 sign-ups each, two rounds, hashing left out)
| (round 1 / round 2) | develop 6b2d36a1 | 36fb922d | 28ce496c |
| --- | --- | --- | --- |
| Samples off: holds, median longest | 3, 10 / 10 ms | 1, 32 / 33 ms | 1, 36 / 32 ms (same code path) |
| Samples on: holds, median longest | 6, 10 / 11 ms | 4, 31 / 32 ms | 1, 63 / 57 ms |
| Another process's save, one sign-up every 20 ms, samples off: median of the 20 longest waits | 19 / 19 ms | 54 / 54 ms | 54 / 34 ms |
| the same, samples on | 19 / 34 ms | 54 / 54 ms | 79 / 79 ms |
| the same, single worst wait, samples off | 34 / 19 ms | 180 / 230 ms | 330 / 230 ms |
| the same, single worst wait, samples on | 130 / 104 ms | 630 / 636 ms | 1635 / 1332 ms |
Without samples (the builder says that is the live server) this commit changes nothing measurable. With samples a save waits longer, and with
sign-ups directly after each other a waiting save can miss the short gaps (SQLite's waiting steps are up to 100 ms), hence the worst waits.
Against develop, one sign-up holds the database about 20 ms longer (samples off). So "others do not wait longer" is not literally true. It is one
short moment per new account, in exchange for no half-made accounts. Accept; one sentence in the PR text (optional).

### E. Other places that save before a step that can still be refused (all older than this PR, not made worse by it; none blocks #691)
Tests: test_review_two_saves.py (copy in /tmp/relay-review/review-691/), a real second connection takes the lock between the two saves.
1. **Archive restore** (account_archive.py restore_archive: `live.execute("COMMIT")`, then rebuild + revision + `db.commit()`): 503 "Relay is busy",
   but the account's training was already replaced. Seen: revision unchanged, so other devices are not told to reload; personal records 0 where a
   complete restore gives 1. Sending it again should repair it (read, not run); closing the app does not. should-fix, own PR.
2. **Pruning safety backups** (account_archive.py L707-718): `shutil.rmtree` runs before `db.commit()`. Commit refused → the backup stays listed
   with no files behind it (`('Before restore ...', False)`), and its content is gone. NOT in the builder's list. should-fix, own PR: commit first.
3. **Auto-save of a forgotten workout** (workout_auto_save.py L82-87): the workout is saved, the second save (delete the live row) refused →
   the owner gets no "saved for you" alert and friends keep seeing the workout as live until it expires; no later check repairs it, because the
   draft is gone. NOT in the builder's list. should-fix, own PR: delete the live row in the first save.
4. Saving a workout, then linking a finished video (`backfill_completed_video_links`): 503 although saved. Sent again under the same
   client_session_id it answers with the saved workout (test_workout_save_sessions.py, `test_retry_recovers_a_save_committed_before_response_failure`).
   Without that id a second workout is stored (seen: 503, 201, 2 stored). `workoutFinish.ts` L278 sends it for every new workout. fine.
5. From reading only, not run: borders, badges, challenges and train-together expiry first save only what was already true; YouTube connecting saves in
   steps on purpose and answers "failed" or "expired"; comments, reactions, friends, merges, imports and import undo save once. fine.

### F. The sign-up itself (items 1 and 2): could not break it up to and including the commit
(An earlier version of this section was written before its runs had finished and was withdrawn at 14:45; everything below has been run.)
- test_review_sweep.py: refuse the sign-up at each statement in turn, compare every table, send exactly the same again, put the data back.
  Without samples, with "database is locked" and with an unexpected error: later member 19 of 19 refusals, first administrator (with data from before
  accounts to take over) 32 of 32 refusals left nothing, and the same sign-up was 201 each time. With samples: 53 of 53 and 64 of 64, the same.
  The commit itself is included (the pool emptied after refusing it, see finding C). Only the one read after the commit fails the promise (finding A).
- The builder's new tests do test it: on the code of 36fb922d 5 of the 6 sign-up tests fail, 1 (the exercise step, already right) passes.
- test_review_race.py, all pass:
  - six at the same moment, samples off and on, same username / same name / same everything: one 201, five 409 (`username_taken`, `display_name_taken`).
  - `manage.py create-user` (another process, outside REGISTRATION_LOCK) half-way: the browser waits, then 409, one account. Killed (SIGKILL)
    half-way: every table as before, the browser's sign-up is 201.
  - the database file may not grow, samples off and on: 6 x 500 at different points, every table as before, then 201.
  - start-up interrupted after two of four accounts were reseeded: nothing kept, the next start repairs all four. A restart with nothing to do
    does not need the lock.
  - an error in the live notice sent right after the commit: 500, account exists, sending again 409. Same gap as finding A.
- From reading: Relay has no single-use invite code (`registration_invite_code` is one server setting), so nothing can be used up. `register` starts no
  session, sets no cookie, tells no friends. If the sign-in after it fails the web app shows `needsSignIn` and does not sign up again.

### G. Undoing an import with the merged code (item 5, "recheck #697"): correct and quick
undo_time.py (timing lane, one run each): two accounts signed up with sample data, 700 workouts (6,300 sets, one new exercise) imported, then undone.
#697 0.09 s, #707 0.09 s, #691 alone 5.41 s. In all three every table (settings, records and sign-ins left out) is row for row as before the
import, and the personal records the app shows are the same as before it.

### H. Together with the two-step sign-up (#677, 95c13d5f): merges cleanly and works
`git merge-tree` of 95c13d5f with 28ce496c, 94f51a69 and ab45f90a: no conflict. On the merged tree of #707 and #677: test_review_two_step.py (check the
names, sign up while another process saves -> 503 and every table as before, check again -> still free, sign up -> 201, name now taken, sign in,
5 or 0 workouts, 100 exercises; samples off/on, first/later member) and #677's own test_signup_check.py: 26 passed.
test_import_mapping_undo.py passes on #697 and on #707.

### I. Small
The message of 28ce496c says "Work in progress: the related test files, #697 and undo-keeps-splits still have to follow". Fine if squashed, otherwise it
stays in the history. The PR text of #691 does not mention sample data or the longer hold yet (builder has the sentences ready). optional.

## Not checked
No browser and no native app (API only, as asked). The full suites were not run here; GitHub's checks are green on all three heads.
"Lock hold" was measured on a busy 4-core machine, not on a server of the live size. Finding E comes from listing every `commit()` in backend/app and
reading those in accounts, archive/backups, imports, merges, photos, sharing, comments, awards, train together, auto-save, feedback and YouTube. NOT read:
notifications, video processing, push tokens, live drafts (active_workouts), routines, training blocks and most of main.py's clip upload. A planned
automatic count of commits per request was stopped for lack of processor time. So a case may be missing.

## Verdict
**Must-fix: none.**
Should-fix, small, may follow after the merge:
1. #691, finding A: build the sign-up's answer before the commit, so nothing that can fail comes after it.
2. Own PR, finding E1-E3 (older than this work): archive restore, pruned safety backups, auto-saved workout still live.
Optional: finding C (failed COMMIT stays in the pool; only without write-ahead logging), the PR text and commit message (I), the longer hold in the PR text (D).

- **#691** (28ce496c): merge
- **#697** (94f51a69): merge, after #691
- **#707** (ab45f90a): merge as far as this fix goes, after #697. I reviewed the arrival of the fix and the undo, not the split handling of #707 itself.
