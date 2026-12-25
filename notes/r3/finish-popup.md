# C4 finish-popup: PAUSED for the usage limit (25 Dec, 03:25 UTC). NOT ready to open yet.

Branch `feature/finish-says-what-you-did` at f7fb8d38, worktree /home/user/wt/finish-popup, all committed and pushed. Merged in: #720, #724, #733 (C8, 2697a476). My server and jobs are stopped. Any `*.pid` files in the scratchpad and in /tmp/relay-review/finish-popup are stale: never kill by them.

## Done
- Code, tests, release note, technical reference, PARITY. The pop-up opens complete: greeting, three lifts and "and N more", one next step. The server only corrects a line in place.
- C8: "Sets" is `workoutSetCounts`; "Plus 2 warm-ups and 1 cardio" below; a cardio-only workout counts its cardio. The partner card uses `partnerSetsLabel`, a missed day shows its date.
- 200 % text: own layout (figures under each other, title scrolls away, Share no longer cut off). Before that fix the title broke as "Up/pe/r" and a corrected line made the sheet jump.
- Found by the related tests and fixed: a change to an exercise (star, edit) answered without `machine_factors`, so the phone lost them.
- Layouts compared: A (rows) chosen over B (card), which was 45 px taller at 320 px.

## Proven, on the code merged with #733
- `vitest run` on finishLines, finishSummary, recordRule, workoutSetCounts, AppPr, trainTogether, activeWorkoutSynchronizer, finishWarmups: 224 pass. FinishedWorkoutPopup + AppFinishSummary: 31 pass.
- TrainTogetherLive, AppTrainTogether, AppMissedDay, AppWorkoutRecovery, AppWorkoutControls, AppMachinePhotos, AppPastWorkoutEditing, AppRepTarget: 294 of 295. The one was my own test expecting "2 sets"; under C8 a run is no set, so it now expects "1 set". Rerun with finishLines and FinishedWorkoutPopup: 98 pass.
- `tsc -b` and `vite build` pass (the Brotli step was cut off by the restart). ESLint on the 63 changed files passes.

## Proven only BEFORE #733 was merged in (repeat it)
- Pictures and heights, server delayed 2.5 s: one height, 383 px, at 360x780, 390x844 and 440x956 (before: 141, 228, 450 px; 390 px on the widest). 200 % text at 320 and 390 px: one height. Long names at 320 and 390 px.
- Offline at 390 px, then back online: one height, the server's four records match the lines. This was one build earlier than the others.
- pytest: finish_lines, personal_records, exercise creation, catalogue, merge, conditional_baselines and up to 14 more files that use the exercise list. Mobile typecheck.

## NOT proven
- pytest on the merged code (only ruff ran), also not after the last edit in `tracker.py` (a return annotation).
- Mobile jest: never finished.
- The greeting in a real browser: the script stopped on a wrong exercise name (fixed in first.json). Only unit tests cover it.
- Dark at 320 px: the picture in media is from BEFORE the last CSS fix and shows the large-text layout by mistake. Do not use it. The repeat died when the browser was closed.
- Two offline repeats stopped at the workout sync question. A crashed run of mine had left a draft on the server; I think that is the cause but did not prove it.
- Nobody has seen "Plus 2 warm-ups and 1 cardio" on a screen yet.

## Left, in this order (S = /tmp/claude-0/s/417721185367/scratchpad)
1. `git merge origin/feature/next-reward` (#736). Conflicts: App.tsx, WorkoutLoggerScreen.tsx, FinishedWorkoutPopup.tsx and its test, finishSummary.ts. The coordinator's rules: its reward shows only without record news and without a tip; check for waiting workouts BEFORE `finishedQueue.queue()`; compute the reward inside `describeFinish`; give it the whole summary.
2. Vitest as listed above plus #736's own tests; then `bash $S/rel2.sh` (pytest, mobile typecheck, jest; it queues through heavy.sh itself).
3. In /tmp/relay-review/finish-popup: `bash build.sh` (queues itself), `bash fresh.sh 8391`, `/tmp/relay-review/heavy.sh bash pics.sh` (all sizes, 200 %, dark, offline, first workout, long names; fullest.json has a warm-up and a run). Check the logs' times, old ones are still there. Look at every picture.
4. `merge-order.py --only none --pairs feature/finish-says-what-you-did`. A pairwise `git merge-tree` at 02:46 found no conflict with #677 to #733. #734 and #735 are not checked; #736 conflicts (step 1).
5. pr/finish-popup.md: replace `{{CHECKED}}`, renew the pictures, add #736 to "Merge first", drop the line that says C5 is not open yet. Then write the final report here.

## What a reviewer should attack
- `checkedLifts` and `data-opened`: can a corrected line still be longer than the first one (320 px and 200 % text)?
- `closedFinishes` in App.tsx: a record said twice, or never.
- `machine_factors` after merging exercises, and an app from before this change.
- No `mobile/` source file changed by me. Existing tests with new expectations: test_personal_records (new field `machine_factor`), AppWorkoutRecovery (the record is named in its line).
