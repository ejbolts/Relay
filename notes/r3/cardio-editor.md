# A15 Editing cardio shows cardio: builder's report

Branch `feature/editing-cardio-shows-cardio`, worktree `/home/user/wt/cardio-editor`, stacked on #695 (`3dd8d9e9`). Ports 8395 (mine), 8396 (#695 as "before").

**Safe stop 24 Dec, 22:2x UTC. Not ready for a reviewer.** Servers 8395 and 8396 and all jobs are stopped.

**Done (pushed)**
- Rule module `cardioEditor.ts`, form `CardioSetFields.tsx`, `cardioEditor.css`, logger, 38 new tests, PARITY, reference, release note (placed with note-anchor.py: free of conflicts with all open PRs and `cardio-without-signal`).
- Layouts compared at 320, 360, 390, 440: grid chosen over list rows (390 px: one exercise 1071 against 1214 px, two 1539 against 1850).
- 15 related test files, 353 tests pass; eslint and prettier clean. Vitest also reports one unhandled error from `CardioScreen.tsx:149` (`scrollIntoView` missing in jsdom) in "confirms an edited session in a toast". My branch does not change that file or its test; I did not run it on the base.
- `AppWorkoutRecovery.test.tsx` changed: the timing test no longer taps the folded set (the fields are open) and reads the length from the header.
- Save proof, part: 60 of 302 workouts = 240 of 1,125 sample sessions opened and saved untouched, 0 differences. `p-bulk.jsonl` has 61 lines: one is left over from an overlapping run. Known and not mine: the server sets the cardio session's unseen `intensity` to "Imported from workout" on any save from the editor; #695 does the same.
- Wrap check, base only: 8 states x 6 widths, label-wrap 7, short-wrap 10, clip 11 (`wrap-base/`).

**Correction:** the sample accounts hold 1,125 cardio sessions, not 402 (the twelve friends have 723). None belongs to a workout, so the proof logs their values again in `sample-new`, one of each activity per workout.

**Left**
1. `npx tsc -b` (last clean before 9719f345) and `npm run build`.
2. Wrap check of mine (stopped half way, no result), 200 % text, dark, tap areas, 1440x900, console errors.
3. Look at: an open set in a cardio session, the menu, row padding at 320 (changed after the last pictures), the one-entry grid (the weekly review covered it).
4. Save proof: rest of bulk, `single`, `gen`, `edit`; photo and shared session; the same `gen` seeds on #695 to compare.
5. Trial merges, before/after pictures, PR text, final report.

**Known gaps so far:** pages are longer than before (one entry at 390 px 961 to 1071, two exercises 1265 to 1539); one logged entry has no tick of its own until a second set is added; a phone's decimal keyboard has no ":", so there 7:30 is typed as 7.5.

**Next commands** (in `/tmp/relay-review/cardio-editor`; the servers' data copies are gone, so `shots.mjs` must post the five sessions again on both ports before a wrap check)
```
(cd /home/user/wt/cardio-editor/frontend && taskset -c 2,3 npx tsc -b) ; bash mem.sh && (cd /home/user/wt/cardio-editor/frontend && taskset -c 2,3 npm run build)
bash up.sh 8395 /home/user/wt/cardio-editor; bash up.sh 8396 /home/user/wt/set-rows
bash mem.sh && node shots.mjs 8395 A 390x844,360x780,320x700,440x956 one,intervals,two,mixed      # same for 8396 with tag before
cd tools && node wrap-check.mjs --port 8395 --accounts sample-regular --screens cardio-editor --widths 320,344,360,390,412,440 --out ../wrap-mine --jobs 1 --baseline ../wrap-base/wrap.json --touch
bash run-proof.sh 8395 bulk 60 302 p-bulk2.jsonl    # then: gen 0 80, edit 0 80, and prove2.mjs 8395 single 0 0 p-single.jsonl
```

## What can be edited today in a cardio-only session (written down before I changed anything)
- **Per set:** time in minutes, distance, RPE, calories, average heart rate, speed (step rate on a stair climber), incline (only if the name or equipment says treadmill), note, tick, screenshot upload and paste, machine (only with two pinned), order, delete, a new set before, between or after.
- **Per exercise:** note, finish tick, fold, recent history, muscle credits, superset, swap, reorder, remove.
- **Session:** name, date, type, start, end, hours, minutes, workout notes, add exercise, previous and next workout, delete.
- **Not in this editor, before or after:** watts, MET and climb ("Edit metrics" in the exercise's list); the zone (worked out from the heart rate).
- **Never shown but must survive a save:** photos, who it was trained with, reactions, comments, set type, warm-up, failed, target reps, body weight, percentile, partial and assisted reps, rest, pinned machines and settings, superset, created at, session id.
