# Review of D3 "A newer export never doubles workouts"

Branch `feature/reimport-knows-exercises` at 58e5e292, only the difference to `feature/undo-keeps-splits` 3dfdf5b9 ("before").
Own worktree `/home/user/wt/rv-reimport` (fix 1 applied, not committed). Scripts, output, pictures: `/tmp/relay-review/rv-reimport/`
(`h.py` is the harness: real API calls against a checkout).

## Verdict: merge after fixes

Two are needed: 1 (a real workout is left out) and 2 (say what comes in again). The core is sound: renames, merges, hand
matches, edits, deletes and undos in any order never doubled or lost anything in 115 random histories.

## Must-fix
1. **New fault: a real workout is skipped as "already in Relay".** When the names do not fit, `recognise_sessions`
   (`tracker_csv.py`, `same_imported_sets`) compares only the numbers with every workout an earlier import of that source added,
   whatever the exercise. Import a file with 1 July Squat 2x10 @60, then one with 1 July Bench Press 2x10 @60: "0 sessions
   added, 1 already in Relay"; before, it was added. Gym, Strong and Hevy alike (`s1.py`, block 1). It hits people with one
   file per exercise or per workout, or a date-range export. 25 made-up members with three such files each: **103 of 450 real
   workouts left out, every member hit; before the change: none** (`partial.py`; few different numbers on purpose, so real files
   are hit less often, but always without a word).
   - Tested fix, about 20 lines and 3 test cases: `rv-reimport/fix-same-numbers.patch`. Sets alone count only for a name
     nobody knows, and only if the file holds a session known from before (then it is a newer copy) or the earlier import kept
     no sessions (older release). Left out then: 21 of 450, all with an import from before this release and a name the account
     does not have. That rest cannot be told from a hand match; the review should name it.
   - An exercise renamed **in the other app** stays recognised (test included), unless it is in every workout of the file.

## Should-fix
2. **The note promises too much, and the review is silent.** The release note says "Workouts you corrected are not doubled, and
   ones you deleted stay deleted". Not so in these cases (all as before the change), where the review only says "Add session":
   - every import made **before this release**, so everybody's first newer export: 1 new day in the file, 3 sessions added
     (`s3.py`, "pre-release, edited / deleted");
   - a workout corrected in **the other app**: one set 60 -> 62.5 adds the whole workout again;
   - Strong read in kg, later in lb, and the workout edited or deleted in Relay;
   - a start near midnight exported in another time zone; a Strength Level file made at noon and again in the evening.
   One line in the review covers them all: "3 sessions to add are from before your last import from this app. If you corrected
   or deleted them since, they come in again." Tried in `idea-warning-and-other-app.patch` (contains fix 1 too; one line is over
   100 characters): it shows in each case above (`s1.py`, `s5.py`), not on a first import or an ordinary newer export. It is a server warning, so old and native apps
   show it. The release note needs "from your next import on".
3. **The new sessions are not in the list.** The review shows the first 50, oldest first. For a file of 115 it lists 12 "Stays
   deleted" and 38 "Skip duplicate" and none of the 3 new ones (`out/ui.txt`). The limit is old, but a newer export always hits
   it. New ones first.
4. **The same file under another app's name.** Read as "Relay" (the default) first and as "Strength Level" later, with a rename
   in between: doubled. A session's fingerprint holds day, names and sets, so it is safe across apps; only the names must stay
   per app. In the same idea patch, tried.

## Optional
5. A name once matched wrongly by hand can't become a new exercise any more: "Automatic match / new exercise" gives the
   remembered one again, and the select no longer says which. Way out: create the exercise first, then choose it.
6. Undoing the second import also forgets its links to workouts of an older import or logged by hand; ones edited since are then
   doubled when the file comes in again.
7. A broken `import_memory:` value (only from a tampered archive) makes review, import and undo answer 500.
8. After ticking the box by keyboard the focus is lost (the box is off while it updates), as with the matches today.
9. TECHNICAL-REFERENCE: a stray space before "Exercise aliases are compared".

## The known limit (older import into an own exercise that was merged away)
Told honestly in the report and the reference, not in the release note. Old workouts are not doubled; the new ones make the old
name again. The review shows it ("New exercises: ..."), and matching it there once is remembered. Whoever overlooks it can undo the
import and match it. Merging afterwards can be refused, because the import guesses other muscles (`s3.py`: 422).

## Tested and fine (on 58e5e292 unless noted)
- **Random histories** (`fuzz.py`): 50 on the branch, 45 with fix 1 and 20 with the idea patch; Strong, Hevy and gym files, 333 imports between renames,
  merges, hand matches, own exercises with the same name, edits, moved days, deletes, restores, undos, and identical workouts on one
  day. Every count in the review and every workout as expected.
- **A real 1.4.2 import**, database upgraded, exercise renamed, one matched by hand, newer Strong and Hevy export: 2 added, 30
  known, no exercise twice (run with fix 1).
- **Undo** first, second, both in either order: the right number comes back, nothing left in `import_memory:` for it.
- **Deleted:** the review says so, the box brings them back, undoing that and deleting twice are right.
- **Archive:** restored into the same account, all is still known. Deleting the account leaves no memory. Another member: 404.
- **Refused saves:** an error before and after each of 4 steps of an import, 4 of an undo, and at both commits: every table the same.
- **At once** (running server): the same file twice: 320 and 0. Undo and import together: no double. Another member's Home meanwhile:
  1.7 s at most.
- **Speed**, timing lane, 2,029 workouts, processor time, one run each, before -> after: first review 1.4 -> 1.8 s, import 10.0 ->
  12.6 s, review again 3.1 -> 3.0 s, undo 0.67 -> 0.56 s. Memory 123 kB for that history. The settings read every request makes:
  7-26 millionths of a second with 1 to 300 remembered imports, so nothing gets slower.
- **Review screen:** 320 to 440 in steps of 10, 320x568, light, dark: nothing wraps badly, clips or scrolls sideways; the box is 44
  high. Double tap, matching while the box is ticked, a failed update and "Try again" are right. No page errors.
- `workoutImport.test.ts`, `WorkoutCsvImport.test.tsx`: 20 pass. No conflict with any open branch (the newest #707 included).

## Tests with fix 1
`test_import_newer_export` (16 and the 3 new cases), `test_import_mapping_undo`, `test_csv_import_safety`, `test_csv_import_formats`,
`test_workout_app_import`, `test_cardio_csv`, `test_exercise_merge`: 147 pass. Two of the three new cases fail without the fix. Ruff clean.
Not run with it: `test_imports_do_not_block`, archive and export tests.

## Pictures
`rv-reimport/shots/`: `import-review-many-390x844.png` (best), `import-review-many-restored-390x844.png`, `sheet1.png`, `sheet2.png`.

## Not tested
The native app, older apps against the new server (read only: the new field is optional, old apps call deleted sessions "identical"),
the full suites, a restore on another server, body-weight files beyond the builder's tests, the speed of fix 1.

# Second look (ff77991f, 24 Dec 16:51-17:10 UTC)

**Verdict: merge after one small fix (S1).** The must-fix is gone: no workout was left out for its numbers alone.
- S1 (fix first, one character): a double from the **same day** as the last import still comes in without a word.
- S2 (small): the warnings box cuts the second warning mid-sentence at 320 and needs scrolling.
- S3, S4 (rare or wording, can wait or be written down as known).
Undo, the box, the order, another app after a rename and 1.4.2 behave sensibly. Import speed is not worse than #707 in one run each.

## Findings
**S1. Same day, no warning.** `comparison_warnings` in `backend/app/tracker_csv.py` compares `workout_date < last_import`. Seen (`s6.py`):
Strength Level file at noon and again in the evening; today's workout imported from Hevy, corrected there, exported again. Both: 1 added,
the first one still there, no warning. The same correction to yesterday's workout is warned. With `<=` both are warned
(tried in my worktree). Cost: a workout really done later on the day of the last import is warned once too.
`last_import` is the UTC day; from reading only, a member far east of UTC can still miss the warning for "today".

**S2. Warnings box.** `.workout-import-warnings ul { max-height: 9rem }` (`frontend/src/styles.css:3626`, older than this branch). At 320 it ends at
"9 sessions to add are from before your last import from"; at 390 both fit, the other two are below the edge.
Pictures `/tmp/relay-review/rv-reimport/shots/second-sheet-320.png` and `-390.png`. About 16rem would hold both new ones at 320 (my estimate, not tried).

**S3. Old import, same file now chosen as another app** (import from before this release, workout corrected or deleted since): comes in again without a
warning, 2 of 5 in `s6.py`, 5 sessions in the random histories. The warning only looks at imports from the same app. On #707 nothing warned at all.

**S4. Wording for apps without the box.** 1.4.2 (and the native app) read "match that exercise or leave them out", but can only match. "match that exercise"
alone would be true everywhere; the box says the rest.

## Checked
- Colliding files, `partial.py` seeds 1-25: **0 of 450** left out (was 103 at 58e5e292, 21 with my patch).
- Random histories, new `fuzz3.py` (whole and partial files, lb/kg, other app, rename, merge, edit, delete, undo, corrected in the source, imports from
  before this release): 28 histories, 119 imports, **0 faults**. 26 sessions doubled with a known cause and the warning, 2 without (S3).
  The first version, `fuzz2.py` (60 histories), stopped 9 times; each time the warning was there and my own list of causes was incomplete.
  These histories are dated in May, so they cannot show S1. The old `fuzz.py`, 15 histories: 0 faults.
- 115-session file (`s7.py`): 3 new first, then 2 deleted, then the known ones.
- Same file as another app after a rename, an edit and a delete: 0 added, 1 stays deleted.
- Older hand match (5 workouts, 1 new day): as it is 6 added, 5 named; box 1 added; matched 1 added. Next review after the box: 0 added.
- Undo: takes back exactly what the import added, with and without the box, and the new exercise; the five are then named again.
- Two sessions that fit one workout: both named after an old import, so the box leaves out both, one of them possibly real. The box says how many.
- 1.4.2's real frontend on this backend (`second-old142-*`): both warnings, new ones first, look-alikes shown as "Add session", deleted ones counted as
  "identical existing sessions". In light mode its warnings are dark on dark; that is 1.4.2's own fault and cannot be fixed from here.
- Browser at 320 and 390, light, Strong file with 4 new, 5 corrected, 14 look-alikes, 3 deleted: one tap leaves out all 14, saved 9 (57 to 66), no
  sideways scrolling, no errors in the page.
- Heavy, one run each in the lane, processor time, #707 then this: first review 1.50 / 1.24 s, import 10.5 / 9.3 s, review again 2.53 / 2.69 s, own export
  2.88 / 3.23 s, after a rename 2.52 / 2.57 s, undo 0.58 / 0.50 s. One run at load 55: read as "no clear difference".

## Not checked in this look
The native app on a device, dark mode and 200% text of the second box, Safari. Of the tests I ran only `test_import_newer_export.py` and
`test_import_histories.py`, with `<=` in place: 28 pass, so no test covers the day of the last import itself.
