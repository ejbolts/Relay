# D21: the question about two devices says what each has

**State at the safe stop (24 Dec, 22:20 UTC): not ready for a reviewer yet.**
Branch `feature/question-says-what-differs`, worktree `/home/user/wt/question-differs`, head `ab76c940`, pushed, stacked on D17 `7052b5f4`.

## Done
- The question lists what only one side has, compared with the finished workout when the app has it, and says what each button does.
- It waits for the finished workout first (5 s at most, 15 s while the app opens) and never comes up when nothing is missing.
- Phone layout: one line per set, the whole question scrolls, button labels wrap.
- PARITY line, technical reference, release bullet. No `mobile/` source, backend or migration change.
- App.tsx reshaped at bf3f04c2 so that it merges with all 44 open PRs (checked with `git merge-tree`; before that #699, #700 and #703 conflicted).

## Left
1. `ab76c940` (title and buttons scroll along in large text) is **not built or looked at**. Reason for it: at 320x568 and 200 % text (root font size) the pinned title and buttons left 0 px for the question. The build was stopped half way, so `frontend/dist` is incomplete.
2. The answers after both buttons in the running app: script written, never run (`answers.mjs`).
3. Picture `after-long-light-100-320x568.png` still shows the weekly review popup; retake. The pictures in the media folder are of 88af566b (same look at normal text size).
4. `tsc -b` and eslint were not run on their own after bf3f04c2 (App.tsx); the related web tests did run after it.
5. `@@CHECKS@@` in `/tmp/relay-review/pr/question-differs.md` is still to be filled in.

## Next command
```
cd /home/user/wt/question-differs/frontend && npm run build
# then serve 8277 (question-differs) and 8278 (finish-other-device) with tools/serve.sh
cd /tmp/relay-review/safe-removal/d21
node shots.mjs 8277 after both,long full      # prints LITTLE ROOM where under 160 px is left to read
node answers.mjs 8277 x finished,both,here
node flash.mjs 8277
```

## Results so far
- AppFinishedElsewhere 8 of 8; without the waiting 3 of 8 fail, as they should.
- Related web tests: 443 of 444. The one failure is `AppExerciseSwap` "asks every time, from every type to every other": it runs into its own 30 s limit. It does the same on D17's code at this load (45 to 60).
- Mobile typecheck clean. Mobile tests `workout/|session/`: 349 of 352.
- The three mobile failures (`savedWorkouts` 2, `swapMachine` 1) fail the same way on D17's code, so they are not from D21:
  - `savedWorkouts`: the test's fake server takes the draft but answers every read with "revision 0, no workout". On a slow run the draft is sent before Finish is tapped, and the next read looks as if the workout had ended elsewhere. With a fake server that remembers the draft both tests pass at the same load (temporary copies, removed).
  - `swapMachine`: its toast mock has no `toastShowing`; read from the error, not tested with a fix.
  - Both can fail in CI on a slow runner. Not changed here, as `mobile/` is off limits.
- Running app at 054d570a: same sets on both, app just opened or already open: never asked, the draft goes. One more set here: asked after 2.7 s (open) and 9.9 s (just opened, loaded machine), sets kept. Before (D17): the question showed for some seconds with equal sets.
- Pictures before and after at 360, 390, 440, light and dark, for five states (`ended` has only the after pictures); nothing runs out sideways after the change.

## Known gaps
- Browser font at 200 % and 320 px: the close button covers part of the title. Same before this change (shared popup header).
- With two different open workouts the question is as before.
- The native sheet lists the open side's sets, but doesn't compare, wait or explain the buttons (PARITY line).
- Idea only, not built: add this device's extra sets to the finished workout.
