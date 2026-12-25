# D21: the question about two devices says what each has

**Ready for the second look.** Branch `feature/question-says-what-differs`, head `d802ceb9`, pushed, stacked on #719 (`7052b5f4`).

## Fixes after the review (each with a test)
1. **Workout opened again (`5266be0e`):** found by `resumingWorkoutId`; the text says that finishing replaces the saved workout and deletes what only that one has; no "count twice". App test red with the old lookup, green now. **Pressed in the running app:** Keep this device, then Finish: Relay asks once more (Discard / Keep my version); after "Keep my version" the saved workout has this device's 90 kg x 3, and the other device's 22 kg x 10 is gone. Use other device: the saved workout keeps the 22 kg x 10, nothing open.
2. **Set names (`2d3bf1f2`):** `setNumberLabels`; others are called Warm-up, Drop set or Attempted. Only for the question when one side has ended; the list for two open versions still counts all sets, as before.
3. **Same exercise twice:** the blocks with the most sets in common are paired first.
4. **Reordered sets:** a row "Curl · set order" with that exercise's sets on both sides.
5. **Cardio** shows seconds ("45 sec", "1 min 30 sec"); this also reaches the list for two open versions, web and native.
6. **Native sheet:** "Ended" instead of "–". No `mobile/` source changed.
7. **Waiting (`370c4f81`, `d802ceb9`):** asked at once when the finished workout is loaded (for one opened again: when its revision is newer). 15 s in all at most while the app opens (was up to 20). Finish pressed meanwhile shortens the wait to 2 s, and its message comes with the question. Measured with the workouts never answered: message after 2.6 s, question after 3.0 s; answered: 0.4 and 0.7 s.
   Finish doesn't force the question up at once on purpose: with equal sets on both phones and Finish on each, that would bring back the flash and the double save.

## Not checked
1. The native sheet on a device, and the whole native group after these fixes: at a load of 50 it was cut off. Its sync tests passed (18 of 18), and the sheet is the only native file that uses the changed rule. The evening before, 352 of 352 passed.
2. Real phones: the second device was played through the API.
3. The full suites (left to CI). Related web tests on the final code: 460 of 461; `AppExerciseSwap` "asks every time, from every type to every other" hits its own 30 s limit under load (passed on the quiet machine).

## Checked on the final build
- Each answer once in three states (finished elsewhere, opened again, ended here), server read afterwards: as the text says.
- Flash with equal sets: none, app just opened and app open.
- Pictures retaken with the new texts (build of `370c4f81`; layout and texts unchanged since): finished, both, long, resumed, ended, here. Wrap check at 320 to 440: only one short last line in a note at 340 to 375; nothing sideways at 200 %.
- tsc, eslint, prettier, build clean. All 53 open pull requests merge with it.

## Seen, not changed
- When another device finishes a workout and opens it again within a moment while this app is open, this one can ask "You ended Push day on this device", although it only followed the other. Seen once, caused by a script.
- `savedWorkouts` and `swapMachine` in `mobile/` can fail on a slow machine: the first has a fake server that forgets the draft, the second a toast mock without `toastShowing`.

## Known gaps
- Browser font at 200 % and 320 px: the close button covers part of the title. Same before this change (shared popup header).
- With two different open workouts the question is as before.
- The native sheet lists the open side's sets, but doesn't compare, wait or explain the buttons (PARITY line).
- Idea only, not built: add this device's extra sets to the finished workout.
