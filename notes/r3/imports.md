# B5. An import no longer freezes everybody

Branch `feature/imports-do-not-block`, worktree `/home/user/wt/imports`, one commit on `origin/develop` 6b2d36a1. Pushed (5e2c3d81). No PR opened.

## What changed
- `tracker.py`: importing, reviewing a file and importing weigh-ins run in a worker thread. Size limits (20 MB, 5 MB) and answers are the same.
- `database.py`, `ImportLane`: files are worked on one at a time for the whole server, outside the five request turns. While one is being saved, other saves wait on the event loop, without a thread or a turn, for up to 8 s. Saves that waited get one second before the next import starts. Undoing an import counts as an import.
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
- `backend/tests/test_imports_do_not_block.py`: 21 pass. Imports are held half-way with events, not timing. Covers reads during each kind of import, more waiting saves than request turns, refusal and retry for workout, live workout, comment, reaction, check-in and cardio (refused whole, then saved once), double tap, two people, review plus import, idle sign-in, expired sign-in, auto-save, presence, cancelled requests, and that no `async` function saves.
- Seeded comparison, 3 seeds: two members import, undo, save, repeat and delete at the same time with refusals, and must end with exactly what each gets alone.
- Broken on purpose: 8 of 8 changes caught. The first version of the tests missed three (no lane, no gap, a cancelled import that keeps the lane); I rewrote those tests. A ninth change turned out to alter nothing (the database's own wait takes over), so it is not counted.
- Related backend tests: 427 in 26 files pass on the pushed code. Merged with B6 (no conflicts), the new tests of both pass together. The full suite was not run (AGENTS.md).
- Five release-notes Vitest files (29 tests), `ruff check`, `ruff format --check` and prettier: clean.

## Checked in the running app
Web 1.5.0, `sample-regular`, 390x844, with the write lock held by a second program. Home with friends' activity opened as fast as without it (5.1 and 6.8 s on this loaded machine). A reaction and a comment got 503, showed as waiting, and sent themselves after release: one of each in the database. Of 80-85 reads per account, for three accounts, none was refused. Not checked in a browser: 1.4.2 and the native app.
Evidence: `/tmp/relay-review/media/imports/` (`kept.png`, `sent.png`), scripts and logs in `/tmp/relay-review/build-imports/`.

## Your second question: GET /api/workouts can answer 500 during a merge
A small, safe fix exists. The list is read in several queries, each seeing the database at its own moment. Starting the read with `BEGIN` in `list_workouts` and `get_workout_snapshot` makes them all see one moment: 5 lines (`build-imports/one-read.diff`). With the reviewers' forced merge, base answers 500 three times out of three, the patched copy 200 three times. Not in this branch.
Risk: low for these two, which only read. It must not be copied to a read that also saves (the award pages), since a save after someone else's save would then be refused at once.

## What a reviewer should attack
- A handler that saves something outside the database before its commit is refused (photos and clips clean up after themselves; read it again).
- `begin_write_now`: it changes the connection's wait to 0 and back. A path that leaves it at 0 would make later saves fail at once.
- Phones that send the same save twice around the 8 s mark.

## Known gaps
- A read that records a new award waits 8 s during an import, then answers 503. It is recorded at a later read with the right date. This only happens when something was earned since the last opening.
- Restoring a whole account archive is not in the lane. Others then wait in the database and get the same 503.
- An import holds the database from start to end. Writing its rows in bulk would shorten that; it is the next step if 8 s refusals bother people.
- Several server processes: each has its own lane, and SQLite's lock with the 503 covers the rest. Relay runs one.

## Draft PR text
**What changed and why.** While somebody imported a file, Relay stood still for everyone: about 10 seconds for a year of training on a small server, 50 for a whole history. Imports now run beside other requests, one at a time. A save that cannot be stored meanwhile is refused after 8 seconds with a "busy" answer that released apps treat as "try again", instead of a bare error.

**How it was verified and how to try it.** `python -m pytest backend/tests/test_imports_do_not_block.py`. On a simulated small server the slowest Home during a whole-history import went from 52 to 1.7 seconds, with the same data imported. To try it: import a large file in one account and open Home and react to a workout in another.

**Risks.** Saves are still held up while an import runs, and are now refused after 8 seconds where they used to wait to the end. Finished workouts, live workouts, check-ins and reactions are kept on the device and sent again. In app versions before 1.5.0 a comment has to be sent again by hand, and so does a cardio session in every version.

**Android and iOS.** Suggestion, not tested on Android/iOS: finish a workout while another account imports, and check that it appears once.

**No media:** nothing visible changes.

Platforms: both (server only)

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01E9xbzckBUghFQX9mwxBQ5W
