# A split saved while its import is undone (for #707)

Branch `feature/undo-keeps-splits-fix`, head `bcb4531b`, pushed: four normal commits on `8c64bf03`, nothing merged.

## Round 2, after the review (`d400c97d`, `bcb4531b`)
- **Finding 2:** after a refusal, the first change to the plan makes both web editors work the message out again from the library they just read. Lost 2 and 4, remove 2: it now says exercise 3; correct that and it is gone. The screen stays where you are. The server's sentence is unchanged, for installed apps.
  The rule is in `splitEditing.ts` (one place, the app can use it). An exercise that was merged is not called lost. If the library can't be read, the message goes at the first change and the next save tells again.
  Side effect: any other save error ("Failed to fetch") also goes at the first change to the plan. The draft stays.
- **Finding 3:** the code says so (`SplitEditorScreen.tsx` and `WorkoutTypeExercisesScreen.tsx` only show the server's text). Line in `mobile/PARITY.md`. No mobile source changed.
- **Finding 5:** copying a split takes the lock first, then checks whether you may see it. New test: 201 before, 403 now.
- The second commit only moves two additions: they stood on lines that #702, #723, #745 and two waiting branches change. No conflict with any open branch now.
- Checks: 132 server tests (exit 0), 918 frontend tests (exit 0), 61 native settings tests and the native typecheck (exit 0); tsc, build, eslint, prettier, ruff clean. The first frontend run ended with exit 1 although all 918 passed: the known race in `CardioScreen.tsx:149`, not touched here. The three new behaviour tests fail without their change.
- Looked at on 360 and 390 px, both editors: two lost ones, remove one, the number matches the card, remove the other, save: 200.

## Cause
The save checked the split's exercises, then wrote. An undo or merge on another device could finish in between. Both already take the write lock before reading; the save did not.

## Change
- `begin_write(db)` in `database.py`: the waiting `BEGIN IMMEDIATE` that undo, merge, #714 and no-photo-left-behind already use. The undo itself is unchanged.
- `routines.py`: new, edit, use, delete and copy take the lock first. Capture reads the history (1.3 s on sample-heavy) before the lock and checks inside it.
- Same fault, same line: exercises of a workout type, machine settings, matched weights.
- Also found: "use this split" against deleting that split left an active split that is gone, and Home answered 404 from then on. Fixed.
- The refusal says where: "No longer in your library: day 1, exercise 6. Choose another exercise there or remove it." Cards and days carry these numbers. The status stays 422. Older apps and the native app show the server's text.
- Web: the refusal was scrolled **underneath the header**, unreadable, and the pickers still offered the lost exercise. Now it is fully visible and the list is read again after a refused save. Workout types too.
- Given test: the undo now runs in its own thread, because on the save's thread it would wait for itself. It also checks the undo's 200 and reads the split back. The accepted answers for the save are unchanged.

## Before and after
| | before | after |
| --- | --- | --- |
| Real server, two sessions, no added delay, sample-admin | 10 of 80 splits lost the exercise | 0 of 80 |
| The same, sample-heavy | 2 of 16 | 0 of 16 |

No 503 or 500 in these rounds; the slowest save on sample-heavy took about 1 s in both.
In the app (390, 360, 440 wide): add the exercise, undo elsewhere, Save: 422, draft complete, swap, Save: 200. The only console line is the 422.
Lock held on sample-heavy, median of 15 (before -> after): new split 1 -> 3 ms, edit 4 -> 9, use 3 -> 8, capture 1 -> 4, workout type 1 -> 7, machine settings 0 -> 1, **copy 1 -> 33**, matched weights 516 -> 624 (its record rebuild was already inside; busy machine).

## Tests
- New `test_exercise_goes_during_save.py`, 21 cases (one from round 2) with competing threads: save first, undo first, merge, copy, use against delete. Without the fix all of them and the given test fail.
- Four web tests (draft kept, list read again, numbers stay right) that fail without the change, and one for the rule.
- Round 1: 19 backend files, 893 frontend tests; tsc and build exit 0; eslint, prettier, ruff clean. The old broken split still opens (existing test, recovery code untouched).
- #715 with this branch (throwaway copy): merges cleanly, its import and undo tests pass. `loose-ends-together` with this branch: new tests and `test_routines` pass.

## What a reviewer should attack
- A route that starts inside a transaction and then calls `begin_write` would fail. I found no such caller, also not in five of the big open branches.
- The competing request gets one second to overtake. On a very slow machine a test could pass without the fix, but not fail with it.
- The list is read again after any refused save, also a lost connection; a failed read is ignored.

## Left, not changed
- **Finding 1, own task:** a live workout with a lost exercise can't be opened any more. It is worse than I wrote before: the person never gets as far as finishing (see Risks below).
- **Finding 4:** favourite, partial sets and machine photo at the same moment as an undo answer 500. Nothing broken is saved.
- **Finding 6:** very many lost ones give a wall of text (42 = 17 lines at 360).
- **Finding 7:** no test turns red without the scroll in `WorkoutTypeExercisesEditor.tsx`.
- Not tried: the native app on a device, a real screen reader. No CI has run on this branch.

## #707's description: sentences to replace
1. "Six new server tests: four ways … All fail without this change." -> "28 new server tests: four ways an exercise can be in use, an account broken by the old version, a worn border and pinned badge after an undo, and two devices saving and undoing at the same moment. Five new web tests for the message in the editors. They fail without this change."
2. "The reviewer looked for every place that stores an exercise and found no other that an undo or a merge leaves broken." -> the same sentence, then: "Saving at the same moment as an undo or a merge could still lose the exercise. That is fixed too: the save now waits, or is refused and says which exercise to change."
3. "The fix is on the server, and the sentence comes from a shared file." -> "The fix is on the server, and the sentence comes from a shared file. The web's two editors show the refusal and keep its numbers right; the app shows the server's text (in `mobile/PARITY.md`)." `Platforms: both` stays.
4. Risks, add: "A workout that was started offline can still get stuck: import, go offline, start a workout with the imported exercise, undo the import on another device, come online. The app then shows \"Workout recovery\" with only Back and \"Retry loading exercises\". The sets are kept, but you can't get to them. This is not new, and is a task of its own."
- Release note: the existing bullet stays right, no new one.
