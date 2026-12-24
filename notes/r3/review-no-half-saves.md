# Review of D18 "A refused save never stops half-way" (f2730e0c)
Independent reviewer, 24 Dec, started 15:52 UTC. Findings as they are found; only finished runs are written as results. Verdict at the end.
Scripts and logs: /tmp/relay-review/review-d18/ (not in git).

## Finding A of #691 (916735cc): closed
My sweep (every statement up to and including COMMIT refused, "database is locked", 4 cases: first admin / later member, samples on / off): 4 passed. Nothing is read after the commit any more. The live notice raising right after the commit: passed (201, no 500). `manage.py` create at the same time: passed. (logs a691-*.log)

## H1 (should fix): a refused restore can be taken for a stored one, and then leaves its files behind
`committed = not live.in_transaction` is wrong when the refusal itself ends the transaction. Two ways, both run:
- **Really full disk at COMMIT** (data folder on a tiny tmpfs, filled just before the commit): SQLite answers SQLITE_FULL and rolls back by itself, `in_transaction` is False. Two tries: 500 each, rows as before except `account_backups`; each try leaves 2 photo files nobody lists (12 files more after two tries) and its own safety backup. After the next good restore both older safety backups are gone (only the failed try's and the new one remain) and the 4 photo files stay for ever.
- A refused statement of the flush inside `restoring.commit()` (`UPDATE user_settings`, `DELETE FROM account_backups` are first sent there): the Session rolls back, same result.
No training data is lost. But the promise "a failed restore no longer pushes out an older safety backup" does not hold, and on a full disk every try makes the disk fuller.
- Comparison, develop's code on the same full disk: no photo file left behind (it only set `committed` after `commit()` returned), so the left-over photos are new with D18. Way out: see "H1, correction tried".

## H2 (should fix or say honestly): when the database is busy, the failed try's safety backup does push out the older ones
Another process keeps the database right after the safety backup, twice; then a good restore (test_review_d18_push.py). D18: backups [A, B] -> [A, B, F1] -> [A, B, F1, F2] -> after the good restore [F2, new]; A and B are gone. `discard_snapshot` needs the same busy database, waits another 8 s and gives up. So in the case the change is about, the draft PR's sentence "A failed restore no longer pushes out an older safety backup" is not true; the builder lists it only as a known gap that the backup "stays". Better than develop all the same (there also: backups listed without files, 1 after the first try, 2 after the second; D18: none).
Way out: write the safety backup's row inside the restore's own transaction (files first, row with the data), then there is nothing to discard but a folder.

## Exits of `restoring_session` (13 cases run, all pass)
RuntimeError, KeyboardInterrupt, SystemExit, GeneratorExit, each at BEGIN, right inside, and after raw + ORM deletes; BEGIN refused by a busy database: foreign keys on for 8 pool connections, another process gets the lock at once, nothing deleted. A pooled connection that still has a transaction open (finding C): BEGIN IMMEDIATE refuses ("cannot start a transaction within a transaction"), so nothing is deleted with cascades on; keys on afterwards.

## Auto-save, every statement refused in turn (34 statements, "locked", unexpected error, disk full)
- Refused at any of the 33 statements up to and including COMMIT: no workout, friends still see it live, the draft is kept, no notice, other devices not told. Refused after the commit (video linking): one workout, no longer live, one notice, nothing twice at the next check.
- D18 alone: after such a refusal the prepared copy is dropped (`_forget`), so a merely busy database can stop the auto-save for good, as on develop. On the combined code (#691) "locked" is tried again at the next check: 33 of 33 saved then, one notice.
- Two members, one refused: the other one saved and told once in 3 checks. A notice that raises: the second member is saved and told at the next check; each told once. Busy database: nothing, then saved and told once.
- Awards: unchanged, in the same transaction as before (`replace_workout`), from reading.

## Another member saves workouts all the time while sample-heavy (1,652 workouts) restores (timing lane, 2 rounds each)
D18 alone: 452 and 390 saves, all 201, slowest 1.59 and 1.61 s, median 0.05-0.07 s. Develop: 459 and 399, slowest 0.89 and 1.05 s. Restore 50-51 s against 51-53 s. Fine for a small server.

## What the member sees when it is refused
Combined code: 503 "Relay is busy with another save. Try again in a moment.", in the open dialog, data as before, the same file can be sent again at once: 200. D18 alone: 500 (develop's code has no busy answer). It took 20.6-24.3 s on the loaded machine, because the safety backup's removal waits another 8 s after the first 8 (see H2). Held for 2 s: waits and succeeds.

## H1, correction tried in a scratch copy (not in the branch)
First try, NOT good: `committed` set by an `after_commit` listener on `restoring`. It cleans up on a full disk, but the builder's own test `test_an_error_right_after_the_save_keeps_the_restored_photos` fails with it: the app-wide listener that tells devices runs first and raises, mine is never called, and the restored photos would be deleted. (1 failed, 22 passed.)
Second try, good in what I ran: in the `finally`, first `committed = True` (unknown counts as stored: a few files too many, never a photo too few), then `live.rollback()`, then compare the stored `workout_cache_revision` with the revision this restore wrote. Without that first line a refusal of this one read deletes the restored photos (seen).
- Statements 164-168 refused with "disk full": rows and files as before. The new read refused: the restore is complete with its photos, only the replaced files stay.
- Really full disk (version without the first line): no photo file left behind. The failed try's safety backup still stays, because deleting its row needs disk space, too: H2's way out would cover that (not tried).
- The builder's tests for this: with the first line the 23 restore tests that refuse, meet another save or fail right after the save pass (`try3-own.log`); without it all 35 of `test_account_archive` but `older_archive`, which my copy could not run (no alembic.ini).

## Live notice that fails right after an auto-save's commit (low)
D18 alone: `hub.training_revision_changed` raising ends the round with InvalidRequestError ("session is in 'committed' state"); `stored` is still empty, because the app-wide listener runs first, so the workout is stored and the owner is not told. Combined code: workout stored, not live, told once, because #691 catches notices that fail. So let #691 go in first or together. (Develop has the same unguarded listener, from reading.)

## Combined code
- f2730e0c + #707 8c64bf03 (with #691 and #697) + #708 adbca814 + #710 a4978db6 + #696 212dd7f5 + `finish-keeps-other-device` 805b829e (has the code of #688's migration 0076 in it): merges without conflict. `test_account_archive` + `test_workout_auto_save` 50 passed; `test_imports_do_not_block` + `test_active_workout_unanswered_saves` 85 passed; my auto-save sweeps and waiting tests as above.
- f2730e0c + #688 c13d11c0: 50 passed (one of them, `older_archive`, in a second run: my first copy had no alembic.ini).
- GitHub's four checks are green on 916735cc (#691). **Corrected 16:55 UTC:** I had written the same for f2730e0c. That was wrong: GitHub has no check run for it (the API answers `total_count` 0), because the branch has no pull request. I had asked for both commits in one command, got one set of four lines back and took it for both; it belonged to 916735cc.
- Not run: browser, native app, full suites, killing the server during a restore.

## Restore, every statement refused in turn (169 statements on any connection, raw ones too; friend's reaction, photo and records in the data)
"locked": 0-171 one by one; "disk full" (SQLite rolls back itself): 0-171 one by one; unexpected error: 150-168 only (I stopped its longer run to save the machine). For each: status, all tables, all files, listed backups against folders, listed photos against files, foreign_key_check, keys on 8 connections, notice to devices.
- 0-165: everything as before, no notice, keys on; the refused try's safety backup is gone and the older ones are there. (In the long runs `users` and `user_sessions` also differ from statement 49/50 on: that is the "last seen" note written every 5 minutes, seen by naming the tables in 5 points and gone in a second run of every other statement without it.)
- 166 `UPDATE user_settings`, 167 `DELETE account_backups`, and 168 COMMIT with "disk full": H1 (one more safety backup, 2 photo files nobody lists). COMMIT refused as "locked" or by an unexpected error: clean.
- Not refused: complete, records there, one notice, no dangling reference.
- Rows are checked for dangling references before the commit; what is written after that check (records, one setting, removal of old safety backups) has no table hanging on it (`personal_records` and `account_backups` are named by no foreign key; from reading).
- Not run: killing the server half-way (from reading: SQLite drops the open transaction; that try's safety backup and new photos stay).
- Older than D18, only noted: a full disk inside the raw part is answered 422 "This file is not a Relay archive, or it is damaged." That sends a member looking for a fault in a good backup.

## Verdict: merge after fixes
1. H1: decide "stored or not" by something a full disk cannot fake (a few lines, tried above).
2. H2: put the safety backup's row into the restore's own transaction, or correct the sentence in `docs/TECHNICAL-REFERENCE.md` ("so failed attempts never push out the copy ...") and in the PR text.
Neither loses training data; both only leave files or push out an older safety backup. Everything else asked for holds. Best merged with or after #691.

# Second look: d76daa4a (with #691 merged in), 24 Dec, from 16:51 UTC
Only what changed since f2730e0c. GitHub has no check run for d76daa4a either (no pull request yet).
- **H1, last statements of the restore refused one by one** (from the records' DELETE to COMMIT, 12 statements; "locked", unexpected error, "disk full" where SQLite rolls back itself): every row and file as before, no notice; the same archive then restores (tried after one of them per kind). Closed. Refusing also the new read `is_listed` after it: rows as before, but that try's photos and backup folder stay (3 of 12 cases, two faults at once; the safe side, as meant).
- **H2, database busy right after the safety backup, twice, then a good restore:** both tries 503 "Relay is busy with another save. Try again in a moment.", everything as before, both older safety backups listed with their files. The good restore then keeps the two newest as always: [A, B] -> [B, new]; A goes because of that good restore, not because of the refused ones. A refused try took 11.2 and 11.5 s here with the real 8 s wait (20.6-24.3 s before). Closed.
- **H1, really full disk** (tiny tmpfs, filled for real; the write-ahead log emptied first except in the "before the photos" case), two tries each, then space again and a good restore. Filled at the commit, during the row copy, before the photos, before the safety backup, and before the upload is unpacked: 500 every time, no row changed, no photo or backup file more or less, both older safety backups there, foreign keys on; the next restore works. Closed.
- **The new safety backup is whole and usable.** After a good restore it is listed and its folder has its id; 5 files with the right sizes and hashes, `integrity_check` ok, no photo missing. Its rows equal the account's rows from before the restore in every table (password hash and last-seen times left out of the comparison), except one setting (the tip generation), which every backup leaves out on purpose. I packed that folder as an archive and restored it: the workout made after the archive came back, records the same, both photos there with their files.
- **Full-disk wording (low, may wait):** right when the row copy is refused: "The server could not save this just now, for example because its disk is full. Nothing was restored, and your archive is fine." But a disk that is full at the upload, the safety backup, the photos or the commit gives a plain 500; from reading `api.ts`, the member then sees "Request failed (500)". With a small history the refusal comes at the commit, not during the copy, so the good sentence is seen by few. Way out: the same `server_cannot_save` check around the whole restore, only when nothing was committed.
- Every 8th-9th statement of the whole restore refused ("locked", "disk full"): everything as before in all 40.
- Tests on d76daa4a: `test_account_archive` + `test_account_backups` 48 passed.
- Combined with #707 8c64bf03, #708 adbca814, #710 a4978db6, #696 212dd7f5 and `finish-keeps-other-device` 059dbbd4: merges without conflict; the auto-save, restore and save tests of `test_workout_auto_save` and `test_imports_do_not_block`: 27 passed. `test_account_archive` + `test_archive_sharing` there: 58 passed.
- Not run: killing the server during a restore (from reading: the data stays as it was; that try's photos and a backup folder that is not listed stay on disk), the hold time again, browser, full suites, #688 on its own.

## Verdict on d76daa4a: merge
H1 and H2 are closed, also on a really full disk. After a good restore the new safety backup is listed, whole and can itself be restored.
Not needed for the merge: the clear full-disk sentence only appears when the row copy is refused, not at the upload, the safety backup or the commit.
Order: #691 first (it is merged in here). GitHub has not checked this branch: open the pull request and wait for its checks.
