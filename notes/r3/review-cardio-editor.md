# Review: A15 "Editing cardio shows cardio" (1a4c00c0, compared with #733 at 2697a476)

**Verdict: merge after fixes.** No value was lost in any path I tried. Four small should-fix points, no must-fix. Scripts and pictures: `/tmp/relay-review/rev-cardio/`.

## Should-fix
1. **A failed "Save workout" looks like a dead button.** The error stands above the exercise (`WorkoutLoggerScreen.tsx:2335`), the details and the big button now come after it. Open a run, heart rate 300, tap the bottom "Save workout": nothing visible happens. Top/bottom of the message in px: 390x844 -194/-139 (#733: 162/217), 360x780 -273/-203 (#733: 6/76, already behind the header), 440x956 -26/29. A save refused by the server (422) at 390: -183/-139 (#733: 457/501). Long strength workouts already have this; for a single run it is new. Suggest scrolling the message into view when a save fails. `f2.mjs`
2. **Text that is no time is saved as its last readable part.** "0:90" then Save stores 9 s and sets the length to 1 min; "1:60:00" becomes 1:06 (66 s), "7:99" becomes 7:09. `CardioSetFields.tsx:37-44` keeps the previous parse when `cardioTimeSeconds` answers undefined (`cardioEditor.ts:186`). Suggest: read 0:90 as 90 s, or mark the field and refuse the save; at least go back to the value before typing. `e1.mjs`, `n1.mjs`
3. **Times over an hour are cut in set rows.** The "Min" box, shared by the live logger and the mixed editor, shows "1:05:" and half a 3 for 1:05:30 at 320, cuts the last digit at 344 and leaves no margin at 360; #733 showed "66". Fine at 390. The pull request says no new cut text at these widths. `WorkoutLoggerScreen.tsx:3571`; `h3.mjs`, `sh-h3b.png`
4. **"A length typed by hand stays" has no test.** With `setLengthFollowsCardio(false)` (`WorkoutLoggerScreen.tsx:628`) removed, all 199 tests of `AppCardioEditing` and `AppWorkoutRecovery` still pass. The behaviour is right.

## Optional
- A step rate on a run (or a speed on a stair climber) has its field but is missing from the folded row (`cardioEditor.ts:147`), while the pull request says "all measurements in it".
- The read-only view behind the previous/next arrows changed too: "Time" there is now the cardio's 22:30, was the session's 1:00:00 (still in the header). Not in the pull request text.
- Visible label and spoken name differ ("Time (min)" / "Duration minutes", "Calories (kcal)" / "Active calories"); with two machines the names repeat without the exercise.

## Tested and fine
- **Length:** 14 orders of time, length by hand, start/end, emptied, 0, over 24 h. Shorter time now shortens the session (#733 kept 30).
- **One to several and back:** Add set in the menu, tick, delete, Undo, delete the other, swap to Stair Climber, add and remove Bench Press and Rowing, finish tick on and off. Where I then saved (sets; strength and Rowing), all values equal the original.
- **Saving:** 62 of 62 generated sessions saved untouched were equal in everything `/api/workouts` returns, leaving out ids and superset numbers. Photo, watts, METs, climb survived a calorie change. I did not rerun the 1,125 or the one-field runs.
- **Trouble:** double tap sends one save; conflict and "Keep my version"; no signal and retry; refused and retry; Back asks only after a real change, also with the browser's back. "Load latest" asks once more, the same in both; I did not go further.
- **Live logger:** 7:30, reload, tick, second set, finish: right values.
- **Look:** 390 light and dark, 200 % text at 390 and 320, extreme values at 320 and 390 on sample-edge (pounds): no sideways scroll, no new console errors from the page.
- **Screenshot** (made-up answer): fills the form, keeps effort and heart rate; warning and failure show beside it.
- **Tests:** 38 new pass; without the editor 10 of 12 screen tests fail, without the following length 2 fail. eslint and prettier clean, build exit 0.
- **Rules:** `cardioEditor.ts` imports only pure shared modules; PARITY.md, reference and release note match; merges with develop without conflict.

**Not tested:** real phones, a training partner, CSV-imported cardio, copied workouts, drafts saved by an older release, two pinned machines, the reward warning (not in this branch), the refused session in the live logger, load sizes.
