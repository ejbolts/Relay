# A split saved while its import is undone (for #707)

Branch `feature/undo-keeps-splits-fix`, head `6f014a2a`, pushed: two normal commits on `8c64bf03`. #707, #697, #691 and develop have not moved; nothing merged.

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
- New `test_exercise_goes_during_save.py`, 20 cases with competing threads: save first, undo first, merge, copy, use against delete. Without the fix all 20 and the given test fail.
- Two web tests (draft kept, list read again); both fail without the change.
- Related: 19 backend files, 893 frontend tests; tsc and build exit 0; eslint, prettier, ruff clean. The old broken split still opens (existing test, recovery code untouched).
- #715 with this branch (throwaway copy): merges cleanly, its import and undo tests pass. `loose-ends-together` with this branch: new tests and `test_routines` pass.
- Conflicts: none with any open branch, and none for #707 alone.

## What a reviewer should attack
- A route that starts inside a transaction and then calls `begin_write` would fail. I found no such caller, also not in five of the big open branches.
- Copying a split holds the lock for 33 ms.
- The competing request gets one second to overtake. On a very slow machine a test could pass without the fix, but not fail with it.
- The list is read again after any refused save, also a lost connection; a failed read is ignored.

## Left, not changed
- A workout in progress that arrives after the undo is still accepted with the lost exercise; finishing it answers 422 "Exercise <id> was not found". The draft is never checked, so a lock does not help.
- Marking a favourite, or partial sets, at the same moment as the undo answers 500. Nothing is saved or broken. A machine photo should do the same (read in the code, not tried).
- Saving a workout is safe: it writes before it checks. Deleting sample data removes no exercises. A backup restore takes the same lock (read, not tried).
- Not tried: the native app, dark mode. No CI has run on this branch.

## #707's description
- "Six new server tests … All fail without this change": now 27, plus two web tests.
- "found no other that an undo or a merge leaves broken": not at the same moment. A split, machine settings or matched weights saved during a merge were lost too.
- "The fix is on the server, and the sentence comes from a shared file": the web editors changed as well. `Platforms: both` stays.
- Worth adding: if the undo comes first, the split is refused and says which exercise to change.
- Release note: the existing bullet stays right, no new one.
