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
