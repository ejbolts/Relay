# B5. An import no longer freezes everybody

Branch `feature/imports-do-not-block`, worktree `/home/user/wt/imports`, four commits on `origin/develop` 6b2d36a1. Pushed (36fb922d). No PR opened.

## After the review (f839d6bf to 36fb922d)
| Point | Done |
| --- | --- |
| 1. Archive restore | Takes the import turn, other saves carry on (`SHARED_IMPORT_PATHS`). The reviewer's `restore3.py 8303 8` on the fixed branch: restore 200, 43 workouts, 99 records before and after, the import waited and then stored its 2,029. Two new tests: an import sent between the two saves of a restore, and a restore sent during an import. TECHNICAL-REFERENCE now says what is true, with the restore as the exception. |
| 2. Clips | Any failure after the file is stored rolls back and deletes it: at the first write and at the last. Two tests. The other upload paths were read: machine photos, workout photos, profile photos and archive photos already clean up on any failure. |
| 3. Requests that save nothing | Rest timer set and cancel and `account-archive/preview` no longer wait. I went through all 135 routes that are not reads: no others save nothing. The two "send a test alert" requests still wait, because they can remove a phone that is no longer registered. |
| 4. Push registration | The second of two simultaneous requests updates the row. Test with both past their check. |
| 5, 6. Undo, sign-in | Comment, docs and PR text corrected. |
| 7. Sign-up | Fixed, it was simple: account, exercises and muscles are one save. Test: refused in the middle, nothing is left, the same sign-up then works. |
| Simpler: review out of the turn | **Kept, measured.** Peak memory with five members reviewing a 19.3 MB file at once: 493 MB in the turn, 896 MB without. One file: 324 and 322 MB, two: 380 and 457 MB. Five at once would leave a 1 GB server little room. |
| Simpler: the 1 s gap | **Kept, measured.** Two imports back to back with six saves waiting, three tries each. With the gap all six are stored before the second import, and a read during it takes 0.1-0.2 s. Without it, in two of three tries only one of six was stored, the other five held every request turn, and the read got no answer within 6 s: everybody is frozen again. The reason is now in the comment. |

**Other paths that commit twice** (listed, not changed):
- Saving a workout: the second save only links a video that was already finished for that day. If refused, the workout is stored, the app sends it again under the same id, and the link is also made at the next start.
- Choosing a border, pinning badges, starting or stopping a challenge: the first save only records what was earned. Sending it again is right.
- Archive restore: an ordinary save of more than 8 s between its two saves could still refuse the second. Imports and their undo were the long ones and can no longer get in.

**Making the undo cheaper** (not built). Nearly all of its time goes into deleting the workouts one at a time in Python, with one cardio delete per workout. Two `DELETE ... WHERE id IN (...)` statements do the same, because the tables already cascade: 0.5 s of processor time instead of 27.3 s for 1,652 workouts, and the same number of rows left in every table (`build-imports/undo_cost.py`, `undo-cost.txt`). About 10 lines in `undo_import_batch`. It must also call `friend_activity.mark(db, user.id)`, since friends' feeds learn of a deletion from the one-by-one deletes.

## What changed
- `tracker.py`: importing, reviewing a file and importing weigh-ins run in a worker thread. Size limits (20 MB, 5 MB) and answers are the same.
- `database.py`, `ImportLane`: files are worked on one at a time for the whole server, outside the five request turns. While one is being saved, other saves wait on the event loop, without a thread or a turn, for up to 8 s. Saves that waited get one second before the next import starts. Undoing an import counts as an import and holds the database longer than the import did.
- `errors.py`, `main.py`: a save that could not get the database answers `503 database_busy` with `Retry-After: 5` and a plain message. Nothing of it is saved. Any other database error is still a 500.
- `auth.py`: the note "last active" (and the sliding sign-in expiry) is written only if the database is free at that moment, otherwise by a later request. **Found on the way, not in the proposal:** this note is written on any first request after 5 minutes, so every member opening the app during an import would have waited 8 s and failed, reads included.
- `presence.py`: a busy database no longer closes the live socket; the app's next report is stored. `workout_auto_save.py`: a workout due for auto-save during an import is kept for the next check instead of being given up.
- `main.py`, `accounts.py`, `tracker.py`: the other `async` handlers that saved on the event loop (push subscriptions, clip and photo uploads) now run in a worker thread too, because one of them waiting for an import would have frozen everybody again.
- `tip_state.py`: uses the shared busy check; its own 503 is unchanged.
- Docs, `release.json`, `RELEASE-NOTES.md`: one bullet after "Imports".

## What the installed apps do with a 503 (web and native 1.4.2, read from their code)
| | 503 | a 500, as before |
| --- | --- | --- |
| Finished workout | kept on the phone, sent again after 5, 10, 20 s ... (same id, saved once) | same |
| Workout in progress | counts as offline, sent again; finishing stays possible | not treated as offline |
| Check-in | stays queued | stays queued |
| Reaction | queued, sends itself | error, lost |
| Comment | 1.4.2: message, text stays; 1.5.0: queued, sends itself | error |
| Cardio | message, form stays, nothing saved | error |

## Timings
Simulated small server (quarter core, 1 GB), another member's view while one member imports the heavy account's history. Taken through the timing lane at load 60-85, one run each, so read them as sizes, not exact values.

| | year, base | year, branch | whole history, base | whole history, branch |
| --- | --- | --- | --- | --- |
| The import (397 / 2,029 workouts) | 9.2 s | 12.8 s | 53.3 s | 57.2 s |
| Slowest Home (4 reads) | 8.7 s | 1.0 s | 52.3 s | 1.7 s |
| Median Home during it | 8.7 s | 0.5 s | 52.3 s | 0.5 s |
| Slowest answer to a small save | 9.3 s | 8.8 s | 53.4 s | 8.7 s |
| Small saves answered 503 | 0 of 4 | 2 of 6 | 0 of 3 | 12 of 15 |
| Finished workout stored after | 9.0 s | 13.5 s | 52.6 s | 60.8 s |

- **A save is not faster.** It still cannot be stored until the import is done; it is now refused after 8 s and sent again. A finished workout is stored a little later than before (retry pauses), once.
- Every session had been idle for 10 minutes, so the "last active" case is included. No read was refused.
- Whole history: the imported data was identical on both (same hash of the exported sets). The year runs were made before I left the new records' ids out of that hash, so they are not compared.
- Memory, two reviews of a 19.3 MB file at once: 167 MB above rest on base, 182 MB on the branch; one file 135 and 131 MB. The branch's resting figure in those runs was about 50 MB higher. Loading the code alone takes the same memory on both; the likely cause is the full record rebuild any release with changed code does at its first start.

## Tests
- `backend/tests/test_imports_do_not_block.py`: 28 pass (7 new after the review). Imports are held half-way with events, not timing. Covers reads during each kind of import, more waiting saves than request turns, refusal and retry for workout, live workout, comment, reaction, check-in and cardio (refused whole, then saved once), double tap, two people, review plus import, idle sign-in, expired sign-in, auto-save, presence, cancelled requests, and that no `async` function saves.
- Seeded comparison, 3 seeds: two members import, undo, save, repeat and delete at the same time with refusals, and must end with exactly what each gets alone.
- Broken on purpose: 8 of 8 changes caught. The first version of the tests missed three (no lane, no gap, a cancelled import that keeps the lane); I rewrote those tests. A ninth change turned out to alter nothing (the database's own wait takes over), so it is not counted. After the review 9 of 9 more are caught; leaving out the 1 s gap got through at first, so that test now checks a fixed time.
- Related backend tests: 427 in 26 files passed on the first commit; 357 in 17 files (accounts, archive, sign-in, uploads, push, imports, catalogue) after the review. It merges without conflicts with develop, B6, B11 and #683, and the new tests of all four pass together (77). The full suite was not run (AGENTS.md).
- Five release-notes Vitest files (29 tests), `ruff check`, `ruff format --check` and prettier: clean.

## Checked in the running app
Web 1.5.0, `sample-regular`, 390x844, with the write lock held by a second program. Home with friends' activity opened as fast as without it (5.1 and 6.8 s on this loaded machine). A reaction and a comment got 503, showed as waiting, and sent themselves after release: one of each in the database. Of 80-85 reads per account, for three accounts, none was refused. Not checked in a browser: 1.4.2 and the native app.
Evidence: `/tmp/relay-review/media/imports/` (`kept.png`, `sent.png`), scripts and logs in `/tmp/relay-review/build-imports/`.

## What a reviewer should attack
- The archive restore in the import turn: a restore now waits, without a limit, for an import in progress, and the reverse.
- `seed_default_exercises` now saves once, at its end; the start-up check and the command line use it too.
- `begin_write_now`: it changes the connection's wait to 0 and back. A path that leaves it at 0 would make later saves fail at once.
- Phones that send the same save twice around the 8 s mark.

## Known gaps
- A read that records a new award waits 8 s during an import, then answers 503. It is recorded at a later read with the right date. This only happens when something was earned since the last opening.
- Signing in, signing up and signing out are saves: during a long import they answer 503 after 8 s (seen for signing in; from the code for the others).
- Five saves that passed the turn just before an import starts hold all five request turns for up to 8 s (the reviewer forced it: another member's read took 8.1 s). Rare.
- Undoing a whole history holds saves longer than the import (the reviewer measured 37 s of processor time against 10 s). As before this change, but see above.
- An import holds the database from start to end. Writing its rows in bulk would shorten that; it is the next step if 8 s refusals bother people.
- Several server processes: each has its own lane, and SQLite's lock with the 503 covers the rest. Relay runs one.

## Draft PR text
**What changed and why.** While somebody imported a file, Relay stood still for everyone: about 10 seconds for a year of training on a small server, 50 for a whole history. Imports now run beside other requests, one at a time. A save that cannot be stored meanwhile is refused after 8 seconds with a "busy" answer that released apps treat as "try again", instead of a bare error. A refused sign-up or video clip leaves nothing behind, and an import can no longer come between the two steps of restoring an account archive.

**How it was verified and how to try it.** `python -m pytest backend/tests/test_imports_do_not_block.py`. On a simulated small server the slowest Home during a whole-history import went from 52 to 1.7 seconds, with the same data imported. To try it: import a large file in one account and open Home and react to a workout in another.

**Risks.** Saves are still held up while an import runs, and are now refused after 8 seconds where they used to wait to the end. That includes signing in. Undoing the import of a whole history holds saves longer than the import itself did. Finished workouts, live workouts, check-ins and reactions are kept on the device and sent again. In app versions before 1.5.0 a comment has to be sent again by hand, and so does a cardio session in every version.

**Android and iOS.** Suggestion, not tested on Android/iOS: finish a workout while another account imports, and check that it appears once.

**No media:** nothing visible changes.

Platforms: both (server only)

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01E9xbzckBUghFQX9mwxBQ5W

## Outside review, round 2
**State: done.** #691 is at 916735cc, #697 (`feature/quick-import-undo`) at 74c3233a, #707 (`feature/undo-keeps-splits`) at 8c64bf03, all pushed. The sign-up fix is in 0794def1 / 7ea05743 / 3dfdf5b9; the commit after it changes only one restore test, one comment and one sentence in the docs, so that they fit D18 as well (`r3/no-half-saves.md`, "Merges"). The review of 28ce496c found one gap (finding A), closed below.

**Finding A: an error after the save.** `register` read the database once more after its only commit, and the live notice sent with the commit could raise. The account then existed, the answer was an error and the same sign-up answered 409.
- `create_user` now returns the finished answer (`UserRead`), built before the commit. Nothing in it saves. `manage create-user` uses it unchanged; `measure/server/seed.py` needed one line.
- A notice that fails in the two commit hooks (training revision, friends' activity) is logged and the request succeeds (`after_commit_notice` in `presence.py`). This holds for every save, not only sign-ups. Windows catch up with their next timed read.
- New tests: a sign-up refused at each statement in turn (19), and one whose notice fails. Both fail on 28ce496c. The contention test now expects that no statement follows the save.

**Cause.** `create_user` relied on its seeding steps to save. `seed_muscle_mappings` and `seed_default_exercises` committed the account with its exercises; the sample workouts, the sample weigh-ins and the records followed in three more commits. If another save took the database in between, the sign-up answered 503 but the account existed. My earlier test refused only the exercise step, so it missed this. Sample data is off on the live server.

**Transaction boundary: one commit, at the end of `create_user`.** The four seeding functions (`tracker.py`, `training_metrics.py`, `tracker_seed.py`) no longer commit; they say so in their docstrings.
- **First administrator:** same function, so taking over the data from before accounts is in the same save.
- **Command line (`manage create-user`):** same function.
- **Start-up seeding (`refresh_derived_data`):** no line changed. It already ends with one commit, which now also covers the exercises. Before, a start refused between exercises and records could keep the new exercises with old records.

**How long the lock is held** (`build-signup/hold.py`, 15 sign-ups in one process, median, fastest in brackets):

| | before | after |
| --- | --- | --- |
| Samples off (live server) | 1 hold, 35 ms (30) | 1 hold, 37 ms (31); same code, so noise |
| Samples on | 4 holds, longest 39 ms (32), together 53 ms (44) | 1 hold, 65 ms (54) |

With samples on, another save waits up to about 25 ms longer. I kept the single save for that.

**Tests**
- The reviewer's test as delivered failed on the old code: `(2, 409) == (1, 201)`.
- It cannot stay as it was: during the seeding the sign-up now holds the lock, so the other writer could not start there. Under the same name, the other writer now tries before every statement. If it is there before the account's first row, the sign-up is refused and every table is unchanged. If it comes later, it gets the lock only once the account, 5 workouts and 3 weigh-ins are stored, and the sign-up answers 201.
- `test_a_refused_sign_up_leaves_nothing_behind` now refuses at four steps and compares every table, cookies and messages to friends. New: `test_a_refused_first_sign_up_claims_nothing`.
- On the old code 5 of these 6 fail (the exercise step passed already); on the new code all 6 pass.
- Also pass on the new code: `test_exercise_catalogue`, `test_training_time`, `test_muscle_credit_audit`, `test_derived_data`, and 3 seeding tests of `test_tracker`. Tests that call a seeding function directly and then read through the app got a `db.commit()` (8 places); no assertion changed.
- Ruff check and format: clean.

**Merges.** `git merge-tree` of 28ce496c is clean with #677, #697, `undo-keeps-splits`, #676 and `members-own-day`. #676's own new seeding test already commits. Nothing merged yet.

**Test files run after finding A**
- #691: `test_auth`, `test_manage`, `test_presence`, `test_admin_presence`, `test_friend_activity`, `test_derived_data`: 116 pass.
- #697 and #707: `test_import_mapping_undo` and `test_friend_activity` pass on each.
- GitHub: all four checks are green on 0794def1, 7ea05743 and 3dfdf5b9; the backend suite is among them.
- `git merge-tree` is clean with #677, #676 and `members-own-day`.

**Open**
- A COMMIT that itself fails leaves its rows in the pooled connection (the review's finding C, older, only without write-ahead logging). Not changed.
- The other early commits the review found are in their own change, D18 (`r3/no-half-saves.md`).

**Sentences for the PR text (#691)**
- What changed: "A refused sign-up leaves nothing behind, also when sample data is on: the account, its exercises and its sample data are one save, so the same sign-up can be sent again. Nothing that can fail comes after that save."
- Risks: "One sign-up holds the database for 32-36 ms at once (develop: 10 ms), or 57-63 ms with sample data on. Other saves wait that long." (The reviewer's measurement.)
