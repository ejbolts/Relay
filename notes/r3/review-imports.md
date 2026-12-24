# Review of B5: an import no longer freezes everybody (`feature/imports-do-not-block`, 5e2c3d81)

**Verdict: merge after fixes.** The headline holds and no save was lost, doubled or put under the wrong account. But one path answers "try again" after replacing an account's data, and two small losses are new. Each fix is a few lines.

## Must fix
1. **An archive restore can answer "busy, try again" after it has already replaced the data.** An import that starts during a restore takes the database between the restore's own commit and its last step (`account_archive.py:824`). Seen live, `sample-regular`: 503, workouts 45 to 44, records 99 to 0 and still 0 after the import. Base does the same damage with a bare 500; new are the wrong message and the sentence "has changed nothing" in TECHNICAL-REFERENCE. From the code: each retry makes a safety copy and only 2 are kept, so two retries drop the copy of the original data.
   Fix: give `/api/account-archive/restore` the import turn with `saves=False` (`database.py:74`, `:397`). Tried on a copy: restore 200, 99 records, the import waited. Add a test. Repeat: `restore3.py <port> 8`.
2. **A refused clip leaves its video on disk.** `main.py:582` (`move_if_accepting`) and the block after it clean up only for IntegrityError, so the 503 leaves the file and the resend stores another. Photos do clean up. On base both ran on one loop, so an import could not cause this (from the code). Fix: on any exception, roll back and delete `stored.path`.
3. **"Rest complete" alerts are lost during an import.** Setting and cancelling the rest timer save nothing, yet wait 8 s and get 503 (test: 503/503, 204 afterwards). The web does not retry (`WorkoutLoggerScreen.tsx:1258`). On base they were late, not lost (from the code). Fix: add both paths to `READ_ONLY_POSTS` (`database.py:81`), and `account-archive/preview` too.

## Should fix
4. **Push registration can now answer 500** (`main.py:351-379`): the same browser registering twice at once hits the UNIQUE constraint, because the handler no longer runs alone on the loop. Catch IntegrityError, then update the row.
5. **Undo holds the database far longer than "as long as the import did"** (`database.py:78`). Whole history: 37 s of processor time, the import 10 s. On a quarter core that is about 2.5 minutes (calculated) of refused saves. Base holds it as long. Correct the comment and PR text.
6. **The PR text should say that signing in is also refused** (503 after 8 s, seen live).

## Optional
7. Sign-up refused between its two commits (forced; milliseconds wide, same on base) answers 503, then "username taken", and the account has no exercises.
8. Five saves already past the lane when an import starts hold all five turns: another member's read took 8.1 s (forced, rare).

## Tested and fine
- **Finished workout, in a browser:** the real 1.4.2 bundle and 1.5.0, finished during a real import and reloaded half-way: 503 four times each, then stored once.
- Same workout sent twice at once, plus a double-tapped import: stored once; 2,029 workouts imported, then 0.
- **Fault injection:** changes sent by 16 test files refused at their first write, then sent again. 727 refusals: only the clips left anything behind.
- SIGTERM mid-import: it finishes. SIGKILL: nothing of it is stored. Importer hangs up: it finishes, the lane is free again. Two undos plus an import at once: consistent.
- `begin_write_now` restores the wait on every path (read only).
- **Headline** (timing lane, one run, a year): slowest Home 1.0 s, none refused.
- Size limits, answers and errors of the import: unchanged in the diff. I did not compare imported data with base.
- The 21 tests pass; six timing-sensitive ones passed three more times at load 50. None covers restore, clips or the rest timer.

## Simpler?
The lane, the 503 and the "last active" change are needed. The file review could leave the lane: it waits for other people's imports, for little measured memory gain. The 1 s gap helps only back-to-back imports.

## Not tested
The native app (code read only: 15 s limit, same queue), comments and reactions in a browser, sign-out during an import, the full suites.

Evidence: `/tmp/relay-review/review-imports/`.
