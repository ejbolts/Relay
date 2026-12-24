> **State, 24 Dec 17:22 UTC.** Head 86078cfd (the reviewer's last points fixed by the coordinator), pushed. Built once; all "after" pictures retaken from it; PR text in `pr/reimport.md`. On this head: `test_import_newer_export`, `test_import_histories` and 22 web import tests pass. Contains #707 (with #691 and #697). Left: opening the PR.

# D3. A newer export of the same app adds only the new workouts

Branch `feature/reimport-knows-exercises`, worktree `/home/user/wt/reimport`, on D2 `feature/undo-keeps-splits` (which is on B12). Pushed. No PR opened; it goes in after D2's.

## What was wrong
A session counted as "already in Relay" only if its exercises had the same names as in the file. After a rename, a merge or a match chosen by hand the whole history was imported a second time, with the exercise the member had renamed made anew. Corrected sessions came in twice too, and deleted ones came back.

## What changed
- **An import remembers** (`import_memory.py`, one account setting per import, like splits; every request leaves out settings with a colon in the key, so nothing else gets slower): which exercise each name in the file became, and a short fingerprint of every session (day and sets as in the file; no names of people, no body weight).
- **A later file of the same app uses it.** Names lead to the exercise they became, also after a rename or merge. A session is known if an earlier import had it, even if it was corrected or deleted in Relay since, or if the account has a workout with the same day, exercises and sets.
- **Not sure is not skipped.** A session with only the day and the sets of an imported workout, under another exercise, is never skipped for that. The review names it ("Looks like one you have"), it is added by default, and one box leaves such sessions out. Matching the exercise does the same, also in the native app and in older apps.
- **The review says what it can't know:** "3 sessions to add are from before your last import from this app. If you corrected or deleted them since, they come in again."
- **New first:** the review lists what will be added first, newest first. The server sorts, so the native app shows it too.
- **Names only within one app.** A Hevy import does not decide what a Strong name means. A known session is known whichever app the file is said to be from, so the same file chosen as another app is not doubled.
- **Deleted stays deleted, said in the review:** "3 sessions already in Relay will be skipped. 1 session you deleted stays deleted." with a box **Add 1 deleted session again**. Undoing an import removes its setting and forgets its sessions, so the file can be imported again.
- Text only in the shared `workoutImport.ts`/`workoutImportMessages.ts`; the native app shows it without a change to its code.

## What can be healed, and what can't
| Situation | Result |
|---|---|
| Imported before this release, exercise made by that import and renamed or merged since | A newer export finds it. Nothing doubled. |
| Imported before, into an exercise the member already had, merged into another since | The review names the old workouts as "Looks like one you have". Match the old name once, or tick the box: nothing doubled, and it is remembered. Without either they come in again. |
| Imported before, matched by hand | The same: named, and the match or the box keeps them out. |
| Imported before, workout deleted | It comes back with the next import (old imports kept no trace of deleted or corrected workouts), and the review says so. After that import, both are respected. |
| **History already doubled** | Not removed automatically: two equal sessions can be real. The member undoes the second import (Settings > Data & connections > Import history); that takes the doubles and the extra exercise away. Importing the newer file again adds only what is new. Left as it is, a further export adds no third copy. |
| Session changed in the other app after the import | Comes in as a new workout, as today. |
| Exercise deleted by an undo | Forgotten; the name starts anew. |

## Old and new versions
Old app, new server: skips and remembers the same; it can't ask for the deleted ones. New app, old server: no `workouts_deleted`, so no box. Old imports have no such setting. A server that goes back a version ignores it.

## Checks
- `test_import_newer_export.py` (16 cases, incl. the finding's failing test). With ten related import, export and archive files: all pass (200 cases). After the change to a setting: the same files again. One case of `test_imports_do_not_block.py` (reads during an import, a timing test) failed once at a machine load of 50 to 70 and passed when the file ran again.
- `workoutImport.test.ts`, `WorkoutCsvImport.test.tsx`: 20 pass. `tsc -b`, eslint, prettier, ruff clean. Mobile typecheck clean, `data.test.tsx` 25 pass.
- **Running app** (sample-regular): import three days, rename the exercise, delete one workout, choose a file with one more day. Old build: "4 sessions will be added" and the renamed exercise made anew. New build: "1 session will be added. 2 sessions already in Relay will be skipped. 1 session you deleted stays deleted."; the box makes it two. 360, 390 and 440 wide: no overflow, no page errors.
- Seen in the same dialog and put right: the warnings were dark text on dark brown in light mode (`importReview.css`). Dark mode is unchanged and was not looked at again.
- merge-tree with D18, D5, `cleared-cardio-stays`, `own-comments-visible`, `kept-buddy-badges` and `records-assisted-bodyweight` on ff77991f: clean.

Pictures after the review (`media/reimport/`): `import-review-similar-after-*`, `import-review-left-out-after-*` (360x780, 390x844, 440x956), `import-review-list-after-390x844.png`, `import-review-left-out-dark-440x956.png`. The older ones of the box for deleted sessions still fit.

Pictures (`media/reimport/`): `import-review-before/after-390x844.png` (best pair), `import-review-add-again-after-390x844.png`, `import-review-after-360x780.png`, `-440x956.png`.

## After the review
1. **Must-fix 1, a real workout left out:** closed as described above. Started from the reviewer's patch; the 21 of 450 it still left out are now named and added.
2. **Release note and review:** the note says "From your next import on, Relay also remembers workouts you correct or delete afterwards. If it isn't sure whether you already have a workout, the review asks you."
3. **First 50:** new sessions first.
4. **Other app after a rename:** fixed, a few lines in `load_import_memory`.
- **Random histories** (`test_import_histories.py`, 6 histories, each 6 imports of everything or one exercise's part, between them renames, merges, matches by hand, corrections, deletes, undos and, in half of them, "import from before this release"). After each review it checks: nothing in Relay is added without being named, nothing new is skipped.
- **Broken on purpose**, 9 single changes (`build-reimport2/mut*.json`): skipping by numbers alone, not naming a session, leaving out the warning, forgetting sessions, bringing deleted ones back, an undo that forgets nothing, names shared between apps, sessions kept per app, oldest first. A test fails for each (the undo and the last three in `test_import_newer_export`, the others in the random histories).
- **The reviewer's scripts on this code:** `partial.py` (15 members, 270 real workouts in files per exercise): none left out. `fuzz.py`: 12 histories, 33 imports, no fault.
- Not done, optional in the review: 5 (a wrong match by hand can only be replaced by another exercise), 6, 7 and 8. 9 is done.
- **Known limit, as before this change:** two exercises matched to the same Relay exercise, from separate files, with the same day and sets, count as one workout ("already in Relay").
- **Wrapping** (320 to 440 in steps of 20, and the same with 200 % text, `wrap-measure.mjs`): at normal text every label of the list and both boxes read well and nothing is cut. With 200 % text the review grows downwards. **Older and in every popup:** at 320 with 200 % text the title and the button "Save import" are cut off (`import-review-text200-320x844.png`). Not changed here.
- **Tests on the final code:** `test_import_newer_export`, `test_import_histories` and `test_import_mapping_undo` 53; `test_imports_do_not_block` and `test_exercise_merge` 58; `test_csv_import_safety`, `test_csv_import_formats`, `test_workout_app_import` and `test_cardio_csv` 80. `workoutImport.test.ts` and `WorkoutCsvImport.test.tsx` 22, release notes 46. Mobile typecheck and `data.test.tsx` (25). Ruff, eslint, `tsc -b`, build: clean. Prettier: clean but for `mobile/PARITY.md`, which already failed before.
- Not measured again: the speed of an import and of the review.

## What a reviewer should attack
- Two real sessions on one day with the same sets: the second must come in (each earlier session is used up once).
- `similar_sessions`: when is a session named, when not? Where the import kept its names, only a name the account does not know; for older imports, any name. Two sessions that fit one workout are both named.
- Size: about 60 characters per session, so 100 kB for 1,600 workouts, read only by an import, an undo and a merge.
- An import that adds nothing leaves no batch and so remembers nothing, as before.
- A backup restored on another server: batches and settings travel with the account.
- **Lost answer:** an import sent again after its answer was lost adds nothing. **One commit:** comparing and saving are one transaction (`BEGIN IMMEDIATE`); a refusal leaves nothing behind.
- The review itself reads in several queries. A save in between could make it count one session wrongly; the import compares again. It does not use `one_moment` (#696), which is not in this branch.

## Draft PR text
**What changed and why.** If you import from Hevy, Strong or another app, rename or merge an exercise and later import a newer export, Relay added your whole history a second time. Now an import remembers which exercise each name became and which sessions it brought in. A newer export adds only the new workouts. Sessions you corrected are not doubled, and sessions you deleted stay deleted; the review says how many, and one box adds them again. If only the day and the numbers match, Relay never skips the workout: the review names it, and one box leaves it out. What is new is listed first.

**How it was verified and how to try it.** `python -m pytest backend/tests/test_import_newer_export.py backend/tests/test_import_histories.py`. The second plays random histories and checks that no workout is doubled or left out without a word. To try it: import a CSV, rename one of its exercises, delete one of its workouts, add a day to the file and import it again. The review offers one new session.

**Risks.** Medium: it decides which sessions are skipped. It never deletes or changes a workout. No migration. Imports from before this release remembered nothing, so workouts corrected or deleted since can come back once with the next import; the review says so. History that is already doubled is not cleaned up; undoing the second import in Import history removes it.

**Android and iOS.** Suggestion, not tested on Android/iOS: import the same file twice in the native app and read the review. The two boxes are not there yet (recorded in `mobile/PARITY.md`).

Merge #691, #697 and #707 first.

Platforms: both (server and shared texts); the two boxes in the review are web only (mobile gap recorded in mobile/PARITY.md)

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01E9xbzckBUghFQX9mwxBQ5W
