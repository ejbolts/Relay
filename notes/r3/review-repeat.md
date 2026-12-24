# C9 Repeat a past workout: independent review (24 Dec)

Head `00b8d8ba`, own copy built and driven on 8341, base on 8342. Evidence: `/tmp/relay-review/review-repeat/`.

**Verdict: merge after fixes**. No way found to replace or lose a live workout.

## Must-fix
1. **The workout type is not kept.** "Today pair" (saved as Push: bench, row, leg press) starts titled "Upper body workout" and is saved as **Upper**. An "Other" one starts titled "Push workout" under a chip saying "Other".
   - Cause: `startTemplate` (`App.tsx:2012`) passes no category, so the logger guesses the type from the exercises. Up next passes one.
   - How often: 3 of 20 sample-edge sessions would change (Full body to Push), none of 43 and 1,652 on the other two accounts.
   - Fix: pass `template.category`, unless that type is archived (Finish would then ask for another type). Native passes none either: add to `PARITY.md`.
   - `d11.mjs`, `d11-live.png`, `d2.png`.
2. **A session whose two exercises were later merged into one cannot be finished.** Repeat starts that exercise twice, the second row with the first one's sets. After logging, the server refuses: 422 "An exercise can only be added once per workout." Nothing is lost, but one of the two must be removed to save. Up next shares this code (not driven there).
   - Fix: keep only the first row per exercise in `sessionTemplateFromWorkout` (`trainingSummary.ts:448`).
   - `d2.mjs`, `d2.png`.

I tried both fixes together in my copy: both sessions saved with the right type, and 18 tests passed. Each needs a test; the archived type is not tried.

## Should-fix
3. **"With your latest weights" is wrong under a cardio session** (`d8-cardio.png`) and for bodyweight. "Same exercises, with your latest sets" fits all. PARITY too.

## Optional
4. **Removed custom type:** the workout starts under it and Finish then says "Choose an available workout type" (builder's picture).
5. **Name:** "Pull A" becomes "Pull workout". The draft says so.
6. **More than 20 exercises: acceptable.** The server refuses to save or import such sessions, so they exist only if an admin's limit was higher.

## Not caused by this change
- Two tabs of one browser: starting in one sometimes shows a false "Workout sync conflict". Same on the base with Up next (`d9.mjs`).

## Tested and fine
- **Live workouts:** A offline repeats and ticks while B logs: on reconnect the app asks, both versions intact. Finish offline, repeat another offline, reconnect: first saved, second live.
- **Waiting for fresh training:** starts once the answers or the 4-second fallback arrive. Edit opened during the wait kept its text; the start probably ran before the editor opened, so typing first is untested.
- **What is filled:** a 2021 session (page 135) got the right order, each exercise's newest sets (checked against the server), nothing ticked, today's date.
- **Supersets, old against new code:** 4,000 random histories, 3,462 type changes. Sets and order identical, no group of one, no two groups joined. A pair kept its group through to the saved workout.
- **Plans and blocks (code read):** a planned day still uses its plan. Repeat uses last sets, not the plan's rep targets, as Up next does without a plan. Blocks do not affect what is filled.
- **Screen:** 320 to 440 px at 100, 150 and 200 % text, light at 100 and 200, dark at 150. Button 44, 66 and 88 px high, never cut. Tab, focus ring, Enter and Back work. One clear action on its own row.
- **Tests:** 45 pass in 5 files, none weakened. Replacing a live workout fails 1 test, dropping supersets fails 2.
- **Merge** with #688 (`c22f7dec`) and #684 (`8ed48cc5`) together: no conflict, 89 tests in 7 files, type check exit 0.
- Release notes, README and PARITY are true, apart from the points above.

## Not tested
Real phone, screen reader, a Train together session, sign-out during the wait, starting from the machine list (button seen there), a workout deleted elsewhere. Pounds, archived exercises, partial or assisted reps and machine photos: only the builder's runs.

## Pictures for the pull request
From `media/repeat/`: `training-sessions-repeat-before-` and `-after-390x844`, `training-repeat-workout-330x715.gif`, `logger-repeat-started-after-390x844`, `logger-repeat-superset-before-` and `-after-390x844`, `training-sessions-repeat-live-after-390x844`, `training-sessions-repeat-after-dark-390x844`. Retake them if the line's words change.
