# Round 4, case 5: #735 `feature/joining-keeps-edits`

**Real.** Head before d7593db2, fix c5b9b1f4. PR text `/tmp/relay-review/pr/joining-edits.md`. Release note unchanged. #713, #686, #696, #682 are contained at
their current heads.

**Cause.** The app asked the editor whether it had changes. A popup over it keeps its text to itself until its own Save, so the answer was "none".
**Change.** Any popup open over a saved workout's editor holds the session. It opens when the popup closes without a change, or when the edit is saved or
discarded. A join link opened over that editor now never leaves it, so what is typed before the answer counts. The editor tells about changes together with the
screen (`useTellUnsaved`), so a popup that closes with a change is never taken for one without.
Files: `App.tsx`, `WorkoutLoggerScreen.tsx`, `workoutEditChanges.ts`, new `popupsClosed.ts` (same file as in #702), a sentence in the technical reference.

**Brothers.** Covers every popup over the editor: name, note, exercise picker, superset, machines, plates, rest time. Tested: name and note.

| Running app, 390x844 | Popup | After Cancel | After Save, Save workout |
| --- | --- | --- | --- |
| before (name, note) | gone, live workout open | | |
| after (name) | stays | session opens once | name stored, session opens once |
| after (note) | stays | not run | note stored, session opens once |

| Tests | Result |
| --- | --- |
| review's test on the reviewed head | fails (field undefined) |
| six new tests on the reviewed heads of #735 and #702 merged | 5 fail, 1 guards what worked |
| eight related files | 76 of 76 |
| #735 and #702 (6c68124a) merged: opening data, join, train together, earlier workouts | 81 of 81 |
| GitHub Checks on c5b9b1f4 | passed |

**Merges.** No new conflict with any branch in `open-refs.txt`, #702 included.

**Own taps.** The coordinator's rule for #702 (a tap opens at once) needs nothing here: only a join's answer waits. Merged with #702, a join's answer also waits
for a split being saved.

**Left.** Signed out from another device while typing loses the text. A workout deleted on another device: the save fails and the editor stays (from the code).

**Into `feature/back-one-place` (tried on e2a3d3f8 with 6c68124a and c5b9b1f4, throwaway copy: types exit 0, six files 316 of 316).** #702 merges cleanly. #735 has one conflict, in `App.tsx` around `restoreNavigation`:
keep back-one-place's side whole, and in its join link block (the one with `appHistory.dropLink()`) replace
`(unsavedEditRef.current || editingWorkoutSavingRef.current) &&` with `workoutEditGuardRef.current !== null &&`. Nothing else.
