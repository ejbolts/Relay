# E3. Deleting an account leaves no photo behind

Branch `feature/no-photo-left-behind` (parent `feature/no-half-saves`, #714), folder /home/user/wt/no-photo-left. PR text: pr/no-photo-left.md.
Verdict: a real fault, the same on develop 6b2d36a1 and on #714; fixed.

## What is real
SQLite has one writer, so an upload and a delete can meet in two orders only.
- **(a) The delete is over before the photo's row is written: already right** on develop and #714, for all kinds. Foreign keys are on
  (`PRAGMA foreign_keys=ON` on every connection), so the INSERT raises IntegrityError; the UPDATE of a missing user matches no row and SQLAlchemy
  raises. Both paths remove the files. Also checked: workout, sample data, exercise merged away, restore of an archive.
- **(b) The photo is saved after the delete read its list of names and before its first write: real.** The row goes, the files stay. The window is
  wider than it looks: the delete reads the list, then waits (up to 8 s) for whoever holds the database, which can be the upload itself or a restore.
  Hits delete_account (profile, machine, workout photo, a whole restored archive), delete_workout, delete_sample_data.
- **(c) Profile photo on two devices:** the photo to delete was read when the request began, before decoding. Two uploads at once, or an upload and
  Remove, left the photo in between.
- **(d) Copy made on request** (older or restored photos): the photo is deleted while its medium/small copy is made, then the copy is put in place.
- **(e) YouTube:** delete_account waited for Google (up to 15 s) before removing any file; a restart in that time left everything.
#714 changed none of (b) to (e): 11 of the 18 tests are red on develop and the same 11 on #714.

## What changed
- accounts.py `delete_account`: BEGIN IMMEDIATE before the lists are read; the profile photo's name comes from the database, not from the loaded user.
  Google is asked last.
- accounts.py `current_profile_photo` (new, small): takes the write lock and reads the photo being replaced. Used by upload and Remove; in the
  upload it is inside the `try`, so a busy database or a missing account removes the new files.
- tracker.py `delete_workout`: the names are read after the first DELETE (one line moved). `delete_sample_data`: BEGIN IMMEDIATE first.
- photo_variants.py `_made_on_request`: after putting the copy in place, look whether the photo still exists; if not, remove the copy and answer 404.
  Every delete removes the photo first and its copy last, so one of the two always sees the other.
- File names are random and never reused, so nothing here can hit somebody else's file. The tests compare both ways: no file too many, none missing.
- Why no lock in `delete_workout`: #683 adds `lock_before_reading(db)` there. A second BEGIN after a clean merge would crash. Checked with both merged.
- Already right, untouched: undoing an import and restoring (#714) read their lists under the lock; `backup-account` removes its folder when the
  row is refused (read, not tested).

## Left to #683
Deleting a machine while another device merges a machine into it leaves the merged one's files (red on develop and here, green on #683 and with
both merged: no-photo-left/test_scratch_machine.py). #683 locks at the top of that function, so I did not repeat it.

## Files
backend/app/{accounts,tracker,photo_variants,workout_photos}.py, backend/tests/test_photos_without_owner.py (new, 18 tests),
backend/tests/test_youtube_connections.py (one more assertion), one bullet in frontend/release.json and docs/RELEASE-NOTES.md after "All or nothing".

## Commands and results
- test_photos_without_owner.py: develop 11 red / 7 green, #714 the same, this branch 18 green. No sleeps, no threads: the other request is sent from a
  hook right before the first writing statement.
- test_youtube_connections: the new assertion is red on #714, green here.
- Related: 152 tests in 11 files and 254 in 6 files green. (One of the 254 needs caplog, which my flag switched off; run again without the flag: green.)
- Real server on 8431, race.py, 60 rounds, upload and account deletion at random moments, other saves holding the database now and then:
  #714 left 21 files without an owner, this branch 0.
- plain.py on the same server: add, replace, view, remove, workout, machine, sample data, account: same answers as expected, 0 files at the end.
- ruff check, ruff format, prettier on both note files: clean. vitest for the release notes: green.
- merge-order.py --pairs with the five named branches: no conflict with this branch. Merged for real with #677 #683 #696 #697 #706 #707 #708 #709 #715 #716
  #725: clean, and 36 photo tests green on the result.
- No type check or build: no frontend source changed. No pictures: nothing visible changes.

## What a reviewer should attack
- BEGIN IMMEDIATE in delete_account fails if its session has already written. The only caller has only read by then.
- Remove photo without a photo now waits for the write lock, too (before: no write at all).
- A photo deleted while its copy is made now answers 404 (before: one last 200).
- An upload whose account, workout or exercise is gone still answers 500, as before. A clean 404 would be nicer; not changed.

## Not covered
- Files left behind by older versions stay. **No clean-up job exists** (only for `*.partial` of videos). An admin would hardly notice: Admin shows the
  size of the whole photo folder and per account, but the per-account sizes leave out the medium copies and the profile photos, so a difference
  proves nothing. Only comparing the folder's file names with machine_photos, workout_photos and users.profile_photo_filename finds them.
- A server killed in the middle of an upload can leave that upload's files, as before.
- On Windows a file being sent can't be deleted; delete_account would stop at it. Not testable here, unchanged.
- The first commit also held the linked `.venv` by mistake; the second takes it out. The diff against the parent is clean, and nothing was force-pushed.
