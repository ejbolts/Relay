# Round 4, case 4: #702 `feature/keep-unsaved-split`

**Real.** Head before d23586f6, fix 088f8fe9. PR text `/tmp/relay-review/pr/unsaved.md`. Release note unchanged.

**Cause.** The leave guard answered "nothing to lose" while a save was under way (`unsaved: … && !busy`), so a waiting start opened over the editor.
**Change.** `useDiscardChangesGuard` hands the screen over while a save runs (`onLeaveWhileSaving`). `RoutinePanel` keeps it (`afterEditor`) and opens it
once the editor closes: after the save, a repeated save, or Back and Discard. A failed save leaves the editor alone.
Files: `WorkoutEditGuard.tsx`, `RoutinePanel.tsx`, `TrainingSplitEditor.tsx`, `App.tsx`, new `popupsClosed.ts`, a paragraph in the technical reference.

**Brothers fixed (same start, an earlier workout's editor).** With changes: closed without a word, now asks. Being saved: the start was dropped, now it opens
after the save. Name or note popup open: closed, now the start waits for the popup (`heldStart` in `App.tsx`).

| Running app, 390x844, save fails | Name | Screen | Back |
| --- | --- | --- | --- |
| before | gone | live workout | the old split |
| after | kept, error, save again works | split, then live workout, one entry | the saved split |

With a save that works: the workout opens once after it. The running app was built before a last tidy-up of `editorClosed` (same behaviour, one argument less).

| Tests | Result |
| --- | --- |
| review's test on the reviewed head | fails (field undefined) |
| five new tests on the reviewed head | 5 fail |
| ten related files | 147 of 150; the 3 were mine (an extra argument), fixed, both files then 53 of 53 |
| final commit: opening data, routine panel, split editor | 82 of 82 |
| types | exit 0 |

**Merges.** No new conflict with any branch in `open-refs.txt`, #734 and #723 included.

**Left, not fixed**
- Signed out from another device, reload, a notification that reloads the page: typed changes are lost, as the PR says.
- "Use split" (the start date popup) while it saves: a start that arrives closes it, and a failure is not shown. From the code, not run.
- Editing or resuming another saved workout while a failed edit waits behind another screen drops that edit. From the code, not run.
- A failed split save scrolls its error under the fixed header (seen at 390x844). Same code on `develop`. `scroll-margin-top` on that line would do.

**Into `feature/back-one-place` (tried on f2c11229, throwaway copy).** #702 merges cleanly. #735 has one conflict, in `App.tsx` around `restoreNavigation`:
keep back-one-place's side whole, and in its join link block (the one with `appHistory.dropLink()`) replace
`(unsavedEditRef.current || editingWorkoutSavingRef.current) &&` with `workoutEditGuardRef.current !== null &&`. Nothing else.
