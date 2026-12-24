> **State, 24 Dec, after the second round.** Head 58e5e292. No migration any more (it was 0076): what an import became is kept in the account setting `import_memory:<batch id>`. So this branch does not need #688.
> Merged in: `origin/feature/undo-keeps-splits` 3dfdf5b9 (#707, with the sign-up fix of #691 and its corrected test). Left: nothing.

# D3. A newer export of the same app adds only the new workouts

Branch `feature/reimport-knows-exercises`, worktree `/home/user/wt/reimport`, on D2 `feature/undo-keeps-splits` (which is on B12). Pushed. No PR opened; it goes in after D2's.

## What was wrong
A session counted as "already in Relay" only if its exercises had the same names as in the file. After a rename, a merge or a match chosen by hand the whole history was imported a second time, with the exercise the member had renamed made anew. Corrected sessions came in twice too, and deleted ones came back.

## What changed
- **An import remembers** (`import_memory.py`, one account setting per import, like splits; every request leaves out settings with a colon in the key, so nothing else gets slower): which exercise each name in the file became, and a short fingerprint of every session (day and sets as in the file; no names of people, no body weight).
- **A later file of the same app uses it.** Names lead to the exercise they became, also after a rename or merge. A session is known if an earlier import had it, even if it was corrected or deleted in Relay since. For imports from before this release: same day, same exercises, same sets, and only then the same sets in a workout that this app's import made.
- **Only the same source.** A Hevy import does not decide what a Strong name means.
- **Deleted stays deleted, said in the review:** "3 sessions already in Relay will be skipped. 1 session you deleted stays deleted." with a box **Add 1 deleted session again**. Undoing an import removes its setting and forgets its sessions, so the file can be imported again.
- Text only in the shared `workoutImport.ts`/`workoutImportMessages.ts`; the native app shows it without a change to its code.

## What can be healed, and what can't
| Situation | Result |
|---|---|
| Imported before this release, exercise made by that import and renamed or merged since | A newer export finds it. Nothing doubled. |
| Imported before, into an exercise the member already had, merged into another since | Old workouts are recognised by day and sets, nothing doubled. The new workouts would make the old name anew (a merge keeps no name): match it once in the review, then it is remembered. |
| Imported before, matched by hand | Old workouts are recognised by day and sets. The new workouts need the match once more; then it is remembered. |
| Imported before, workout deleted | It comes back with the next import (old imports kept no trace of deleted workouts). After that import, deletes are respected. |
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
- merge-tree with every open branch of this review: clean.

Pictures (`media/reimport/`): `import-review-before/after-390x844.png` (best pair), `import-review-add-again-after-390x844.png`, `import-review-after-360x780.png`, `-440x956.png`.

## What a reviewer should attack
- Two real sessions on one day with the same sets: the second must come in (each earlier session is used up once).
- The fallback "same sets, other exercise" for old imports: only for workouts made by an import of the same source.
- Size: about 60 characters per session, so 100 kB for 1,600 workouts, read only by an import, an undo and a merge.
- An import that adds nothing leaves no batch and so remembers nothing, as before.
- A backup restored on another server: batches and settings travel with the account.
- **Lost answer:** an import sent again after its answer was lost adds nothing. **One commit:** comparing and saving are one transaction (`BEGIN IMMEDIATE`); a refusal leaves nothing behind.
- The review itself reads in several queries. A save in between could make it count one session wrongly; the import compares again. It does not use `one_moment` (#696), which is not in this branch.

## Draft PR text
**What changed and why.** If you import from Hevy, Strong or another app, rename or merge an exercise and later import a newer export, Relay added your whole history a second time. Now an import remembers which exercise each name became and which sessions it brought in. A newer export adds only the new workouts. Sessions you corrected are not doubled, and sessions you deleted stay deleted; the review says how many, and one box adds them again. Matches you chose by hand are remembered too.

**How it was verified and how to try it.** `python -m pytest backend/tests/test_import_newer_export.py`. To try it: import a CSV, rename one of its exercises, delete one of its workouts, add a day to the file and import it again. The review offers one new session.

**Risks.** Medium: it decides which sessions are skipped. It never deletes or changes a workout. No migration. Workouts deleted before this release can come back once with the next import. History that is already doubled is not cleaned up; undoing the second import in Import history removes it.

**Android and iOS.** Suggestion, not tested on Android/iOS: import the same file twice in the native app and read the review. The box for deleted sessions is not there yet (recorded in `mobile/PARITY.md`).

Goes in after #(D2).

Platforms: both (server and shared texts); the box for deleted sessions is web only (mobile gap recorded in mobile/PARITY.md)

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01E9xbzckBUghFQX9mwxBQ5W
