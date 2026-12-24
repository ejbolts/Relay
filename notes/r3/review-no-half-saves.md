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
Second try: see below.

## Restore, every statement refused in turn (169 statements on any connection, raw ones too; friend's reaction, photo and records in the data)
"locked": 0-171 one by one; "disk full" (SQLite rolls back itself): 0-171 one by one; unexpected error: 150-168 only (I stopped its longer run to save the machine). For each: status, all tables, all files, listed backups against folders, listed photos against files, foreign_key_check, keys on 8 connections, notice to devices.
- 0-165: everything as before, no notice, keys on; the refused try's safety backup is gone and the older ones are there. (In the long runs `users` and `user_sessions` also differ from statement 49/50 on: that is the "last seen" note written every 5 minutes, seen by naming the tables in 5 points and gone in a second run of every other statement without it.)
- 166 `UPDATE user_settings`, 167 `DELETE account_backups`, and 168 COMMIT with "disk full": H1 (one more safety backup, 2 photo files nobody lists). COMMIT refused as "locked" or by an unexpected error: clean.
- Not refused: complete, records there, one notice, no dangling reference.
- Rows are checked for dangling references before the commit; what is written after that check (records, one setting, removal of old safety backups) has no table hanging on it (`personal_records` and `account_backups` are named by no foreign key; from reading).
- Not run: killing the server half-way (from reading: SQLite drops the open transaction; that try's safety backup and new photos stay).
- Older than D18, only noted: a full disk inside the raw part is answered 422 "This file is not a Relay archive, or it is damaged." That sends a member looking for a fault in a good backup.
