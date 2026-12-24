# C9 Repeat a past workout: builder's report (24 Dec)

Branch `feature/repeat-workout`, head `c60223db`, pushed, 4 commits on `origin/develop` 6b2d36a1. No pull request opened.

## What changed
- An open session card in Training has **Repeat workout** on its own full-width row under the exercises, above Export / Resume / Edit / Delete. Under it: "Same exercises, with your latest weights".
- It starts a new workout today: same exercises, same order, nothing ticked, not linked to the old session.
- While a workout is live the same button reads **Open current workout** and opens that one. Nothing is ever replaced.
- Also in the "All workouts on this machine" list (same card; native has it there too). Not on friends' sessions (native has none there), nor on a session still being sent.
- No server work. No `mobile/` source file changed.

**Which weights:** the newest ones, by the native rule. Each exercise takes the sets of its own latest session, not those of the session repeated. That is why the line under the button is there.

## Files
`frontend/src/RepeatWorkoutButton.tsx`, `repeatWorkout.css` (new), `HistoryWorkoutCard.tsx`, `HistoryScreen.tsx`, `App.tsx` (`startTemplate`, now also used by Home's identical inline code), `appStyles.ts`; tests `AppRepeatWorkout.test.tsx`, `repeatWorkout.test.ts` (new), `SharedWorkoutHistory.test.tsx` (one test added); `frontend/release.json`, `docs/RELEASE-NOTES.md`, `README.md`, `mobile/PARITY.md` (one line after "Training: Sessions"). The rule itself was already shared (`sessionTemplateFromWorkout`, `templateDraftMovements`); nothing was copied or extracted.

## Checks
| Check | Result |
| --- | --- |
| `npm run build` (includes `tsc -b`) at the final code | exit 0 |
| eslint and prettier on the changed source and test files | clean |
| `AppRepeatWorkout` (6) + `repeatWorkout` (4) | 10 passed |
| AppPastWorkoutEditing, AppOpeningData, AppWorkoutRecovery, trainingSummary, appStyles, release x3 | 8 files, 276 passed |
| `SharedWorkoutHistory` | **7 passed, 1 failed**; see below |
| Mutations, one at a time: no wait for fresh training / ignore a live workout / reversed order | each fails 1 to 2 tests |
| Wrap check, sessions, 3 accounts, 6 widths, against the shared baseline | 0 new, **0 fixed**; open cards covered |
| Throw-away merge with `keep-back-off-weights` | no conflict; 84 tests pass; type-check exit 0 |
| `git merge-tree` with `no-false-empty`, `home-text-in-one-piece` | no conflict (tests not run merged) |

- **The failing test** is an existing one ("puts reaction and comment buttons on each profile workout"). It waits 1 s for a lazily loaded sheet. It failed twice out of twice on untouched `develop` here too, and passed on my branch with a 20 s wait in a throw-away copy. I did not change it. CI should settle it.
- Not run: mobile typecheck and Jest (no module the app imports changed), backend tests (no backend change), the logger bench (the logger is untouched), full suites (AGENTS.md).

## In the running app (own copies of the sample data)
- **Placement at 360 px:** inside the action row it wraps to two lines beside Edit and drops to 36 px high; at the top of the card it sits right under the tap that opens the card. Own row under the exercises: one line, 44 px. Chosen.
- **Sizes:** 24 sizes (320 to 440 by 10, all brief sizes, 1440x900), light on sample-regular and dark on sample-edge: button 44 px, hint on one line, no sideways scroll.
- **Double tap (90 ms):** one workout. **Back at once:** workout kept, card says Open current workout. **Reload:** same workout.
- **Offline, opened offline, 4 s slow API:** starts; the tick made offline reached the server with no conflict. The "Getting your latest training" wait did not appear in the slow run; it is proved by the App test only.
- **Workout started on another device while the card is open:** button changes to Open current workout and opens that one.
- **Left running since yesterday:** the app's "Unfinished workout" question covers Training first; after Resume the card says Open current workout.
- **One session with** warm-up, drop, failed set, notes, superset, partial and assisted reps, bodyweight, machine photo, cardio, and a renamed, a merged and a hidden exercise: all exercises in order. Pounds, a Strong import and 25 exercises: right order, nothing ticked.
- **Console:** no new errors. sample-edge's 404 for a workout photo is the same on the base.

**Not tried in the app:** a real Train together session (from the code it is an ordinary saved workout plus "trained with"; Repeat starts a solo one), a friend's profile (unit test only), a session with no exercises (the server refuses to save one), a merged build with the back-off branch in a browser. The catalogue has no assisted-lift exercise; only assisted reps were tried. No real phone, no screen reader.

## Known gaps (all native behaviour too, from its code)
1. **Name not kept.** The new workout is named after its type ("Pull A" becomes "Pull workout"). CHANGES' challenge 1 says native keeps it: its button passes the name, but `WorkoutProvider.start` never reads it.
2. **Supersets, exercise and set notes, RPE, partial and assisted reps are not carried.**
3. **Set count can differ from the session repeated.** It follows each exercise's latest session, and `latestExerciseSets` adds sets when that one had fewer working sets than the one before.
4. **More than 20 exercises:** the server's default limit (`exercises_per_workout`) refuses the new workout at Finish with "This workout couldn't be saved." and no reason. Nothing is lost (Review workout), but Repeat makes it easier to reach. I raised the limit on my copy to create the 25-exercise session, then put it back.
5. **Removed custom workout type:** Finish asks for another type first.

## Found, not caused by this change (reproduced on the base)
- **False "Workout sync conflict"** when the page reloads before the server's answer to a new workout arrives. Same on the base with Up next. Hold back the answer to `PUT /api/active-workout`, then reload: `/tmp/relay-review/repeat-workout/lost-answer.mjs`. Worth its own task.
- Starting from Training shows Home behind the opening workout sheet, for every start.

## For the lead
- PR #676 (`epic-bell-gy9gat`) conflicts in `docs/RELEASE-NOTES.md`: its picture and this first bullet are added at the same spot. Keep both, picture first.
- Commit 2ac3fcea alone fails the type check (test files); c60223db fixes it.

## What a reviewer should attack
- Any way to lose or replace a live workout: two tabs, two devices at the same second, sign-out in between.
- Whether "Same exercises, with your latest weights" is clear enough given gap 3.
- Waiting for fresh training: the exercise list is fixed at the tap, so an exercise merged elsewhere during the wait would start blank (reasoned, not tested).
- Repeat beside Resume on today's session: are the two clear?

## Pictures (`/tmp/relay-review/media/repeat/`)
Recommended: `training-sessions-repeat-before-390x844.png`, `training-sessions-repeat-after-390x844.png`, `logger-repeat-started-after-390x844.png`, `training-repeat-workout-330x715.gif` (1.77 MB, real recording). Also 360 and 440, dark at 390, and `training-sessions-repeat-live-after-*`. Before and after are from the same day and data.

## Draft PR text
**Title:** Repeat a past workout

### What changed and why
Open a past session in Training and choose **Repeat workout** to start it again today: same exercises, same order, your latest weights filled in, nothing ticked. The phone app already has this and the rule was already shared; the web had no button for it. While a workout is running the button opens that one instead, so nothing is replaced. Weights come from each exercise's latest session, which can be newer than the one repeated, so the line under the button says so.

### How it was verified and how to try it
Unit and app tests cover order, latest weights, nothing ticked, a live workout here or from another device, one left running, double tap, Back, and waiting for the latest training. Tried in the running app with isolated sample accounts at 24 sizes from 320 to 1440 px, light and dark, offline and on a slow connection. The wrapping check found nothing new. To try it: Training > Sessions, open a session, Repeat workout.

### Risks
Low: no server or stored-data change. As in the phone app, the workout's name, supersets and notes are not carried over. A session with more exercises than the server's limit (20 by default) can be repeated but not saved until some are removed.

### Android and iOS
Suggestion, not tested on Android/iOS: the app could show the same line under its button, and keep the session's name, which its button already passes on.

Platforms: web (difference recorded in mobile/PARITY.md)
