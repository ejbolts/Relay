# D18. A refused save never stops half-way

Branch `feature/no-half-saves`, worktree `/home/user/wt/no-half-saves`, on `origin/develop` 6b2d36a1, with #691 (916735cc) merged in. Pushed (d76daa4a). No PR opened. Merge #691 first.

**Done / left:** done: code, tests, docs, release bullet, measurement, breakages, combined run. Left: opening the PR, which also starts GitHub's checks. No further commands needed.

## What changed
**Restoring a full backup** (`account_archive.py`)
- Before: one save replaced the data, a second worked out the records and told other devices to reload. If the second was refused, the answer was an error, but the data was already replaced, the records were missing and other devices were not told.
- Now: one commit for the rows, the records, the new revision and the end of old safety backups. `restoring_session` gives the plain connection that copies the rows and a normal session on the same transaction.
- The safety backup made before a restore is listed by that same commit. Before, every failed try pushed out an older one: after two failed tries, the copy from before an earlier, wrong restore was gone.
- Whether a failed commit was stored after all is read from the database: that backup's row is there or it is not. A full disk ends the transaction by itself, so the transaction's state cannot tell (review, H1).
- A full disk while the rows are copied is no longer answered with "not a Relay archive, or it is damaged".

**Old safety backups** (same file)
- Before: files deleted first, then the save. If that was refused, the backup stayed listed with nothing behind it.
- Now: they go in the restore's commit, their files after it.

**Auto-saved forgotten workout** (`workout_auto_save.py`)
- Before: the workout was saved, then a second save ended the live workout. If that was refused, friends kept seeing it live and the owner got no notice.
- Now: both in one commit. If linking a finished video to the stored workout then fails, the owner is still told; the next start links it.
- Each owner is told as soon as their workout is saved. Before, an error at the next member's workout lost the notices of all workouts saved in that round.

I read every other place in the server that deletes files the database names (photos, videos, profile photo, account): all delete after the commit already.

## Tests
**After the review (H1, H2; d76daa4a).** Four new cases, all failing on f2730e0c with #691: a refusal at the last flush, one at the commit that ends the transaction as a full disk does, three busy tries in a row followed by a good restore, and a full disk during the copy. `test_account_archive`, `test_account_backups` and `test_workout_auto_save`: 62 pass; the restore tests of `test_imports_do_not_block` and `test_workout_reminders`: 8 pass. Not run here: a really full disk (the reviewer's tiny-disk script) and the hold time again. The rest of this section is from before the review.

New: 10 for the restore (`test_account_archive.py`), 6 for auto-save (`test_workout_auto_save.py`).
- A restore refused at seven steps, the commit included: every row and every file is as before, and the same restore then works.
- Another process takes the database right after the safety backup: nothing is replaced, and every listed backup has its files.
- Another process takes it right after the restore's commit: the answer is 200 with records and a new revision.
- An error right after the commit keeps the restored photos.
- Foreign keys are on again on every connection of the pool, after a success and after a refusal.
- Auto-save: friends stop seeing the workout with the first commit; a refused save leaves it running; a workout its owner saves at that very moment is not announced as saved by Relay.
- **On develop's code:** 12 of the 16 fail. The other 4 pass on both and guard the new code: the two refused auto-saves, the owner saving at that moment, and the error right after the commit.
- **Broken on purpose:** 12 single changes to the new code (`build-half/mut-arch.json`, `mut-auto.json`), such as leaving foreign keys off, deleting files before the commit or ending the live workout in a second save. Each makes a test fail.
- **On the final code (f2730e0c):** `test_account_archive` 35 and `test_workout_auto_save` 14 pass. `test_account_backups`, `test_workout_reminders`, `test_read_cache`, `test_conditional_opening_reads` and `test_presence`: 73 pass.
- Release notes tests (46) and prettier pass. Ruff check and format: clean. The full suite was not run here; **GitHub has not checked this branch at all** (looked up again at 16:49 UTC: no run for f2730e0c or d76daa4a, although the review calls f2730e0c green), because its checks run only on pull requests. Opening the PR starts them.
- One existing helper changed: `save_due` in `test_workout_auto_save.py` makes a list, because `save_due_workouts` now hands over each workout as it is saved.

## How long a restore keeps other saves out
sample-heavy (1,652 workouts, 664 records), restoring its own archive; another process tried to save every 4 ms (`build-half/hold.py`, timing lane, 3 rounds each, load about 42):

| | develop | branch |
| --- | --- | --- |
| Times other saves waited | 0.9 s, then 0.4-0.6 s | once, 1.0-1.6 s |
| Whole restore | 45-49 s | 42-53 s |

Records and workouts were the same after every restore. The longer single wait is well under the 8 s a save waits before it gives up.

## What a reviewer should attack
- `restoring_session` switches foreign keys off on a connection of the app's pool and on again. If that ever failed, later deletes on that connection would leave rows behind.
- A restore now waits 8 s for the database, like every other save, instead of 30 s, and then answers "busy, try again" (#691).

## Known gaps
- If the server is stopped between the commit and deleting files, those files stay on disk unused. Stopped during a restore, its new photos and unlisted safety backup stay, too.
- Saving a workout by hand links a finished video in a second save. If that is refused, the app sends the workout again and gets the stored one (the review checked this). Not changed.

## Merges
`git merge-tree` is clean with #691, #707, D5 (`restore-keeps-privacy`), `cleared-cardio-stays`, `own-comments-visible`, `kept-buddy-badges`, `records-assisted-bodyweight` and `reimport-knows-exercises`.

**A clash that merge-tree does not show, fixed in #691.** #691's `test_an_import_never_comes_between_the_two_saves_of_a_restore` paused the restore while its records were worked out. With D18 that is inside the one save, so another member's save got a 503 and the test failed on the combined code. It now pauses where neither version holds a lock, and is called `test_an_import_waits_until_a_restore_has_finished`. It still fails when a restore does not take its turn. A comment in `database.py` and a sentence in the technical reference were reworded to be true with either version. No behaviour changed. New heads: #691 916735cc, #697 74c3233a, #707 8c64bf03.

**On the combined code** (D18, #707 with #691 and #697 in it, D5, `cleared-cardio-stays`, `own-comments-visible`): `test_account_archive` 35, `test_workout_auto_save` 14, and the restore and sign-up tests of `test_imports_do_not_block` 9: all pass.

## Release bullet
"**All or nothing:** Restoring a full backup finishes completely or changes nothing, and a workout Relay saves for you stops showing as live to friends at once." It sits after "Smoother everywhere", where no other branch adds one.

## Draft PR text
**What changed and why.** Three things were saved in two steps, and a server too busy for the second left them half done. Restoring a full backup could leave the account without its records. Tidying up old safety backups could leave one listed with its files gone. A forgotten workout that Relay saved could stay live for friends, without a notice to its owner. Each is one save now, and files are deleted only after it. A failed restore no longer pushes out an older safety backup, even when the database stays busy or the disk is full.

**How it was verified and how to try it.** `python -m pytest backend/tests/test_account_archive.py backend/tests/test_workout_auto_save.py` refuses a restore and an auto-save at each step and compares every row and file. To try it: Settings > Data & connections > Full backup, download one, log a workout, restore the backup. Records, workouts and photos are back.

**Risks.** While a long history is restored, other people's saves wait once for 1.0-1.6 s, instead of 0.9 s and then 0.4-0.6 s (sample account with 1,652 workouts, busy machine).

**Android and iOS.** Suggestion, not tested on Android/iOS: restore a backup on the web and check that the phone reloads its workouts.

**No media:** nothing visible changes.

Merge #691 first: it answers a busy database with "try again", tries a refused auto-save again and keeps a failing live notice from failing a stored save.

Platforms: both (server only)

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01E9xbzckBUghFQX9mwxBQ5W
