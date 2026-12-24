# Review of D5: restoring a backup never shares more than now (`feature/restore-keeps-privacy`, c6f76604)

**Verdict: merge after fixes (2 small ones); both are in at adbca814, so: merge, at adbca814, once CI is green (see the end).**

At c6f76604: For every ordinary backup the promise holds. A crafted file breaks it, and a backup that shares less
takes your present choices away without a word.

## Must-fix
1. **A crafted backup still opens what is off.** `backend/app/account_archive.py:843` stores the compared choices only `if sharing != archived_sharing`.
   With the text `'no'` (also `'off'`, `'false'`, `'n'`, `'f'`) in `profile_sharing.share_body_weight` of the backup, Pydantic reads it as off, so both
   sides look equal and nothing is stored. The raw text stays in the live row, and SQLAlchemy reads any text as on.
   Reproduced: public profile with body weight and notes off, restore the file: 200, `sharing_kept: false`. Afterwards `GET /api/sharing` says
   `share_body_weight: true, share_notes: true`, and another member's profile answer has `shares.body_weight: true`. 5 of 6 words tried.
   The file must be tampered with, so this is rare, but the module promises that the upload is untrusted. **Fix:** always write the validated
   choices (drop the `if`; with no row on either side that stores the defaults, which mean the same), and add the case to `test_archive_sharing.py`.
2. **Less sharing comes back silently.** Private at the time of the backup, public with friends now: after the restore a friend gets 404 on the profile,
   the person's own Social answers 403, and neither the confirmation nor "Backup restored." says so (`sharing_kept: false`). In the mixed case
   (public without notes now, friends only with notes in the backup) the confirmation says "from when you shared more" while the profile goes from
   public to friends only. develop does the same, so it is no regression, but the task asks that no choice is lost silently. **Fix:** a second additive
   preview field (the result is narrower than now) and one sentence, for example "Your profile will share less after this, as it did then."
   Keeping the narrower rule itself is right: leaving sharing alone would publish a private backup on a new account, which starts public.

## Tested and fine
- **All sharing choices:** `profile_sharing` holds all eight (visibility, notes, body weight, body sizes, goals, machine photos, online status, live workout).
  I went through `ACCOUNT_ROWS` and all `UserSetting` keys: nothing else opens anything. There is no per-workout choice. Friends, blocks, reactions,
  comments, invites and Train together are not restored. The old `share_cardio` column comes from the backup but nothing reads it.
- **Real backup from 1.4.2** (made with the v1.4.2 code, then the database upgraded): restored onto private, onto friends only with weight and online
  off, and onto public. All three came out exactly as just before, and `sharing_kept` was right each time (true, true, false).
- **Refused half-way:** a database error forced at five points of the restore, including right after the sharing was stored: 422 each time,
  sharing row and workouts identical to before. The choices are read inside the write transaction, so a second device can't slip between.
- A backup with two sharing rows and one of another account on this server: refused, nothing changed.
- **Time, sample-heavy (20.6 MB, load 33-70, so rough):** preview 0.21-0.31 s on develop, 0.22-0.27 s here; restore 40.5-43.2 s on develop,
  43.0-49.7 s here. The change adds two one-row reads and one write; I read the difference as load, not as proof.
- **Pictures** at 320x568 and 360x780 looked at: the old warning is in view at 320x568, the new line needs a scroll there; nothing wraps badly.
- Repo rules: additive field, shared text, PARITY line and release bullet present. Merges cleanly with D8 (merge-tree).
- `test_archive_sharing.py` and `test_account_archive.py` ran to the end without a failure.

## Optional
- Friends' open windows are not told after a restore changed the sharing (`update_sharing` calls `hub.notify`; the restore does not). As on develop.

Not tested: the running app in a browser (I looked at the builder's pictures), dark mode, the native app.

## Fixes looked at (27690641 and adbca814)
- Must-fix 1: the checked choices are always written. My crafted files (all six words) now leave body weight and notes off. Done.
- Must-fix 2: new preview field `sharing_reduced` and a sentence for each case: less, more, and both at once. For a private backup on a public profile the
  preview now says so. Done. The mixed sentence ("What you kept private back then becomes private again.") is long but right; I did not see it on a screen.
- At 27690641 two new tests failed (the test's own crafting broke a database rule); adbca814 repairs that in the test only.
- All 20 tests of `test_archive_sharing.py` pass (run at 7dd25cc2, which contains adbca814). The new picture at 390x844 is fine.
