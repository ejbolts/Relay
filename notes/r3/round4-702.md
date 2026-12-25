# Round 4, case 4: #702 `feature/keep-unsaved-split`

**Real.** Head before d23586f6. Fix 088f8fe9, corrected in 6c68124a. PR text `/tmp/relay-review/pr/unsaved.md`. Release note unchanged.

**Cause.** The leave guard answered "nothing to lose" while a save was under way, so a waiting start opened over the editor.
**First fix, wrong for taps (088f8fe9).** It held every change of screen. GitHub's "preserves later navigation when a split save finishes in the background"
(`AppWorkoutRecovery.test.tsx`) found that. I had not run that file.

**Now**
- *Nobody tapped just now* (late start, a join's answer): `openUninvited` in `App.tsx` hands the screen to the panel (`saveHold`). It opens once the editor
  has closed. A failed save leaves the editor alone.
- *Own tap*: opens at once, as before. If the save then fails: "Your split wasn't saved." with **Edit split**, which opens the editor as it was typed
  (`SplitDraft`: name, days, start date, in use or not). Small, because the editor's page is taken down on a tap and only needs other first values.
- *Both, in either order*: the tap wins. The waiting workout is dropped and has to be started again.
- `WorkoutEditGuard.tsx` is as it was before the case.

**Workout editors.** Being saved: a tap already opened at once and a failed save already kept the entries. A late start waits, and a tap elsewhere drops it.
Name or note popup open: only the late start waits for it. With changes: a late start asks (before: closed without a word).

| Running app, 390x844, save fails | Result |
| --- | --- |
| before, late start | name gone, live workout open |
| after, late start | editor kept with its error; after a second save the workout opens, one entry |
| after, tap on Settings, then the late start | Settings stays; message; Edit split brings name and days back; saving returns to Settings |

The tap was sent by a script, because the editor covers the whole page. For a person it is a phone's Forward or a tapped notification.

| Tests | Result |
| --- | --- |
| review's test on the reviewed head | fails (field undefined) |
| `AppOpeningData` | 36 of 36, 12 of them new |
| `AppWorkoutRecovery` (unchanged), panel, split editor, guard, notes, guide, types | 299 of 299 |
| the 28 other `App*` files | 238 of 239; `AppExerciseSwap` "asks every time" ran into its own 30 s |
| that test with more time, same slot | passes: 33.1 s on the old code, 23.0 s on this one, so the machine |
| merged with #735: opening data, join, train together, earlier workouts | 81 of 81 |
| types | exit 0 |
| GitHub Checks on 6c68124a | passed |
| the new tests on d23586f6 | 8 of 12 fail; 4 guard what worked |

**Merges.** No new conflict with any branch in `open-refs.txt`, with #735 or with `feature/back-one-place` (tried on e2a3d3f8; #735's one conflict there is in round4-735.md).

**Left, not fixed**
- The message goes after a few seconds, or when the app is left, and the typed split with it.
- Signed out from another device, reload, a notification that reloads the page: typed changes are lost, as the PR says.
- "Use split" (the start date popup) while it saves: a start that arrives closes it, and a failure is not shown. From the code, not run.
- Editing or resuming another saved workout while a failed edit waits behind another screen drops that edit. From the code, not run.
- A failed split save scrolls its error under the fixed header (seen at 390x844). Same code on `develop`. `scroll-margin-top` on that line would do.
