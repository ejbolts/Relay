# D21: the question about two devices says what each has

**Ready for a reviewer.** Branch `feature/question-says-what-differs`, head `1bfe24d4`, pushed, stacked on #719 (`7052b5f4`).

## Not checked
1. The native app itself: only its tests ran (352 of 352). How its sheet looks with the longer list was not seen on Android or iOS.
2. Real phones and two real browsers at once: the second device was played through the API, and offline by blocking the sync requests. After an offline start the script had to send the browser's "online" event; without it neither this build nor #719 asked again within 20 s in the state "ended here" (nothing was lost).
3. The full suites (left to CI). The 444 related web tests and the mobile tests ran before the last small fix (`59ce5ed4`); after it the question's own and the sync tests ran again (49 of 49). The pictures are of `59ce5ed4`, except the states ended, here and changed (88af566b); `ended` has no before picture.

## Checked
- tsc, eslint, prettier, build: clean. All 52 open pull requests merge with it (`git merge-tree`).
- Answers in the running app, server read afterwards: finished elsewhere: keep = open with all sets under a session of its own, the finished workout unchanged; other = nothing open, the finished workout unchanged. Ended here: keep = nothing open; other = open here with the other's sets.
- Flash with equal sets: none (app just opened, app open). #719 showed it for 0.5 s on the quiet machine.
- Found in this round and fixed: once the draft had gone by itself, the question flashed for 0.4 s with "Ended" on both sides (`59ce5ed4`, with a test that fails without it).
- Wrap check of the question at 320 and 440: no finding at normal text size; nothing sideways at 200 %. There the title and buttons scroll along, as they had covered everything at 320 px (`ab76c940`).
- The four failures of the evening (web `AppExerciseSwap`, mobile `savedWorkouts` 2 and `swapMachine` 1) came from the loaded machine: all pass on the quiet one. `savedWorkouts` stays fragile, as its fake server forgets the draft.

## Known gaps
- Browser font at 200 % and 320 px: the close button covers part of the title. Same before this change (shared popup header).
- With two different open workouts the question is as before.
- The native sheet lists the open side's sets, but doesn't compare, wait or explain the buttons (PARITY line).
- Idea only, not built: add this device's extra sets to the finished workout.
