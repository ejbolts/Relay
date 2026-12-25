# Review of feature/undo-keeps-splits-fix (6f014a2a, two commits on 8c64bf03)

**Verdict: merge.** The fault is real, the lock closes it, nothing got slower that a person would notice. Two small should-fix items (2, 3)
can go into this branch or the next one. The left-over case (1) is older than this change, but worse than the report says: own task.

## Findings
1. **Own task, serious, not caused here: a live workout with a lost exercise cannot be opened any more.** No race needed.
   Import, go offline, start a workout with the imported exercise, log a set; undo the import on another device; come online.
   The open logger turns at once into "Workout recovery … Reload the exercises to resume it" with only Back and "Retry loading exercises"
   (`App.tsx:937`, `:3098`; `workoutMovements.ts:43`). Retry and reload change nothing, a second device shows the same screen.
   No Finish, no swap, no Discard: the person never gets to the 422 the report names. Only way on: Training > calendar > an empty past day
   > "Cancel & create new", which throws the sets away.
   Finished offline first: card "Exercise 0829285c-… was not found. Discard / Review workout"; Review opens the same dead end.
   Same on the parent (8c64bf03). On develop (6b2d36a1) it happens **online too, without going offline**; #707 already cures that (tried: kept, finished).
   The sets are not deleted (device and server keep the draft), but nobody can reach or save them.
   Smallest safe fix, not built: the undo leaves the removed exercise's snapshot in a settings row; when a draft or a workout names that id,
   the server puts the exercise back with the same id. Heals old builds and the native app too, no migration. Plus "Discard workout" on that screen.
2. **Should-fix: the numbers go stale while the person corrects.** Lost: day 1, exercises 2 and 4. Remove 2 as told: the message stays and still says
   "exercise 4", which is now a healthy one; the lost one is 3 (tried, `errors.py:131`, `RoutinePanel.tsx:927`). Followed to the letter it removes a good
   exercise. The web has just read the library again, so it can name the exercise or mark its card. Swapping instead of removing is safe.
3. **Should-fix (AGENTS.md, parity):** the web now re-reads the library after a refused save, the native split editor does not
   (`SplitEditorScreen.tsx:372`). Read in the code, not run. Needs a line in `mobile/PARITY.md`.
4. Optional: favourite, partial sets **and machine photo** against an undo answer 500 (4, 2 and 5 of 25). Nothing broken is saved; the photo code
   deletes its files again. The same `begin_write` before the check would make them 404. Not new.
5. Optional: `copy_routine` (`routines.py:383`) checks "may I see this member" before it waits for the lock and reads their split after it.
   Swap the two lines. With the lock held 1.2 s, 4 of 6 copies finished after the friend had ended the friendship. The parent finishes late too, but reads before.
6. Optional: very many lost ones give a wall of text (42 = 17 lines at 360). "day 1: exercises 2, 3" would be shorter.
7. Optional: taking out the scroll in `WorkoutTypeExercisesEditor.tsx:73` turns no test red. The other three web parts do.

## Tried
- Races, real server, two sign-ins, random offsets. Undo, merge and delete against new, edit, copy, capture, use, type, machine:
  before 4 broken of 605 (type exercises 2, edit 1, capture 1), after 0 of about 650, among them 28 on sample-heavy and 24 against sample data removal.
  No 5xx, no "locked", no 503 in the saves this change touches. Matched weights only in the server tests, not on the real server.
- Lock held by hand: 3 s, all saved after the wait; 9.5 s, 503 with Retry-After after 8 s and nothing saved.
- Every new lock is taken once per request. Capture reads the history before it. No files or network inside.
- Time on sample-heavy, alternating, median of 12, before -> after ms: new 15 -> 20, edit 14 -> 21, use 10 -> 11, capture 1756 -> 1614, copy 29 -> 28,
  type 14 -> 13, machine 6 -> 6, delete 7 -> 11. Busy machine.
- Each of the 9 locks taken out alone: 1 to 4 tests red. New test file + given test on the parent's code: 21 failed, 25 passed.
- The given test still proves the same: red without the lock in `create_routine`. The undo's own thread is needed, or the save would wait for itself.
- App at 360 dark, 390, 440, seven days, long name, three lost ones: message whole and visible (parent: under the header), draft kept, lost ones not
  offered elsewhere, swap one, remove one, save: ok. Workout type editor at 360 dark: ok. Offline: "Failed to fetch", draft kept, saves later.
- Enter on Save works. The message is a `role=alert`; focus falls to the page after a refusal, as on the parent. No real screen reader tried.
- #715 merged in: clean. Two groups of import, undo, merge and split tests: 121 passed, exit 0; 114 passed, exit 0.
- Branch alone: 46 passed (new file and import undo). Web: 27 passed. Build with tsc exit 0, ruff, prettier, eslint clean.

## Sentences for #707
- "now 27, plus two web tests" is right (6 + 20 + 1). 21 of them were seen red on the parent, the first six not tried again here.
- "found no other that an undo or a merge leaves broken": change is right. Plain words: "Saving at the same moment as an undo or a merge could still
  lose the exercise. That is fixed too."
- "The fix is on the server": add "and the web's two editors show the refusal". `Platforms: both` stays, with the line from finding 3.
- Under Risks, add finding 1: a workout started offline can still get stuck.

## Not checked
Native app, a real screen reader, the old web build against the new server, a backup restore as the other side, reload with the editor open.
