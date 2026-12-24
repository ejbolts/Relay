# C9 Repeat a past workout: builder's report (24 Dec)

Branch `feature/repeat-workout` (#700), head `bfc7533c`, pushed, final. **Depends on #696: merge #696 first.** The two sections below are the latest; the rest describes the earlier rounds.

## Joint review of #700 with #684, #695, #696, #703 (F1, F2, F3)
- **F2 (`8a15de87`), slow older-history read:** the reviewer's patch, checked and taken over. Sessions are kept by workout and those with a working set counted once.
  - Failed before: the new test counts lines and calls in `tracker.py` for 40 and 80 warm-up-only sessions: 4,485 to 15,205 before (3.4 times), 1,247 to 2,327 now (1.9 times).
  - Same answers: 968 old and new reads are identical (17 sample accounts at 4 dates, 300 random accounts at 3 dates, with mixed rows, warm-ups, cardio and merged exercises).
  - `time_warm.py`, median CPU time: 4,387 ms before, 579 and 486 ms now.
- **F1 (`6445a7f5`, `bfc7533c`), nothing shown in the search:** the Repeat button itself says "Starting…" (`aria-busy`) while it waits and keeps the focus; a second tap does nothing. The same button serves the list, a machine's history and the search.
  - Failed before: three cases in `AppRepeatWorkout.test.tsx` (Home not confirmed yet, older history loading, a second workout taking the first one's place).
  - Real browser, joint merge: one line, same size as before and nothing sideways at 320, 360, 390 and 440 px; 130 % text at 320 and 390 px. Search at all of them, machine history at 320 px with 130 %.
- **F3 (`6445a7f5`), the line above the sets:** it now names the weight that is filled in.
  - **Done differently from the request:** the logger gets `latest` and `latest_working`, not `latest_working ?? latest`. Otherwise the "last done" date and the "Last time" note would have jumped back to the older session.
  - Also fixed: for merged exercises in loaded workouts the line read only the first one's sets, while the filled-in rows used both. This is in shared code, so the native app gets it too.
  - Failed before: one case in `AppRepTarget.test.tsx`, two in `exerciseHistory.test.ts`. The native app's remaining difference is in `mobile/PARITY.md`.
- **Whole way in the running app** (local merge with #684, #695, #703): opened through the search and through a machine's history, all 10 suggested sets shown, logged and saved (201). The reviewer's search and Repeat test passes there. Editing the new workout saves (200).
- **Old fault, also on `develop`:** editing an old workout that holds a merged exercise twice is refused (422, "An exercise can only be added once per workout."). Not changed here.
- **Checks:** 6 backend files, 91 passed; native typecheck and 44 related tests pass; repeat, target line and history tests pass. `git merge-tree` of `bfc7533c` is clean against 14 open branches, #681, #684, #693, #695, #696, #699 and #703 among them. GitHub's checks are green on `bfc7533c`. I stopped a local rerun of ten more App and history test files before it gave a result.
- **Not tested:** the wait in the plain list in a real browser (my script could not hold Home back; the App test covers it). A screen reader. The own branch's local build ran while the last commit was being made, so GitHub's build is the proof for it.

### More sentences for the PR text
> While Repeat waits for the latest training, the button itself says "Starting…", also in a search result, and a second tap does nothing.
> The older-history read no longer slows down for an exercise that is only ever logged as warm-ups.
> The target line above the sets now names the weight that is filled in when the last older session had only warm-ups.

## Outside review, round 2 (item 5: an empty set list during an edit)
- **Cause, confirmed:** `GET /api/exercise-history-baselines` read workouts, settings, weigh-ins and sets in separate queries. A second device that replaced the workout between the first and the last left "Old day" without sets.
- **Failed before:** on `f3479971` (with #696 merged, before the fix) the reviewer's `test_old_session_keeps_sets_while_another_device_edits_it` failed with `('Old day', [])`. My wider test in `test_conditional_baselines.py` puts a save before every query in turn. Without the fix its workout case fails at query 4; its training block, fresh start and weigh-in cases also pass without the fix, so they only guard.
- **Fix (`ab877d49`):** the whole baseline read runs inside #696's `one_moment`. That helper fails a read that saves anything, and none of the tests hit it. The other device's save is neither refused nor held up in the tests. #700 changes no other read that takes several queries.
- **Results:** both tests pass. 8 backend files (merge, baselines, history windows, one-moment reads, settings, blocks, cardio, personal records): 144 passed, exit 0. Ruff clean.
- **Speed (Heavy, best CPU time on a busy machine):** 302 ms on the base, 294 ms now: not slower.

## Outside review (round 1, finding 2: sets of merged exercises dropped)
- **Cause, confirmed:** `exercise_history_baselines()` kept only the first matching movement of an exercise's latest workout. A second cause in the web app: while that older history was missing (loading or failed), the repeated workout started with blank sets although it was on screen.
- **Failed before:**
  - Server: 100 kg x 6 and 80 kg x 8 gave only `[(100, 6)]`; three merged rows gave 2 of 5 sets; merged cardio gave `[2]` instead of `[2, 4]`.
  - Web: today's tests on the old sources (`ae55b35b`): 8 failed, 31 passed (`/tmp/relay-review/repeat-workout/codex/before-web.txt`). The machine-history test with a complete server answer passes on both; the one with an answer saved before the fix failed.
- **Changed:**
  - `4a4648de` server: `latest` has the completed sets of every movement of that one workout, in order. Two optional fields added: `latest_working` and `working_sets_before`. Nothing removed; older apps simply get all the sets.
  - `3966a799` web and shared: a repeated workout carries its own sets. Condensed older history now follows the same rules as loaded history (warm-up-only sessions skipped, short sessions filled up).
  - `07286d20`: that rule moved to `frontend/src/olderSession.ts`, which leaves the import line as on `develop` and removes the conflict with #684.
- **Files:** `tracker.py`, `tracker_schemas.py`, `App.tsx`, `olderSession.ts`, `workoutStartMovements.ts`, `workoutSets.ts`, `trainingSummary.ts`, `types.ts`, `TECHNICAL-REFERENCE.md`, `PARITY.md`. Tests: `test_exercise_merge.py`, `test_conditional_baselines.py`, `repeatWorkout.test.ts`, `AppRepeatWorkout.test.tsx`.
- **Baseline not loaded yet, or failed (web):** Repeat waits, asks once more after a failure, and after about 5 s at most starts with the session's own sets and says newer ones could not be checked. The native app starts at once with those sets (recorded in `PARITY.md`).
- **Download (Heavy):** 16,701 to 16,782 bytes compressed (+81).
- **Results at `3966a799`:** build passes; 18 related web test files, 326 passed; the two repeat files passed just before that commit (38). Native typecheck and 65 related tests pass, but that run overlapped the move in `07286d20`.
- **With #684, #695 and #703 merged locally (`07286d20` plus those three):** build passes and 7 test files pass (152), including a throw-away test that the 80 kg back-off sets keep their weight when 105 kg is logged on the first ones.
- **`git merge-tree` at `ab877d49`:** clean against #684, #695, #703, #681, #682, #683, #704, #676, `records-assisted-bodyweight` and `quick-import-undo`.

### Not done at that time (since done, see the joint review above)
- **The drive through the running app** (merge, open, repeat, finish, edit; also through #703's search). The script `/tmp/relay-review/repeat-workout/codex/way.mjs` was stopped before it printed any result. To resume: serve `/home/user/wt/repeat-tmp` (local merge with #684, #695, #703 and `ab877d49`, not pushed, already built) on 8323 and run it.
- **No automatic test opens the workout through #703's search**; that path was only read in the code.
- **Branch on its own after `07286d20`:** web build and tests ran only in the local merge, not on `ab877d49` itself. GitHub's checks were not looked at.

### Risks
- Editing an old workout that holds a merged exercise twice may be refused by the existing rule "An exercise can only be added once per workout." Not tried; not changed here.
- When the loaded months hold exactly one session of an exercise, filling up a short session does not look at the one before it in older history (as before).

**Ready to merge:** yes, after #696, and with or after #684.

### Sentences for the PR text
> **Merge #696 first:** this uses its `one_moment` helper.
> Repeating a workout from before the loaded months now brings back the sets of all merged exercises, in order. The older-history answer includes every movement of the latest workout and gains two optional fields; nothing is removed, so installed apps keep working.
> That answer is now read from one moment of the database, so an edit on another device can no longer leave a workout without sets in it.
> If older history is still loading or cannot be read, the web waits up to about 5 seconds, then starts with the session's own sets and says that newer ones could not be checked.

## After the review (`09a54547`)
1. **Type kept.** `startTemplate` passes the saved type through a new pure function, `startUnderSavedType` (`workoutTypes.ts`). An archived or removed type, built-in or your own, is dropped and the logger names the workout from its exercises, so Finish no longer asks for another type. Until the account's types have loaded, the workout's own copy decides. The native app does not use it yet; recorded in `PARITY.md`.
2. **Merged exercises start once**, where the first one was, in `sessionTemplateFromWorkout`, so also for Up next and in the native app.
   - **Sets of both are kept**, in order. `latestExerciseSets` (shared) now reads every row of the exercise instead of the first, so adding such an exercise from the picker fills in both too. Only sessions with merged exercises are affected.
   - A superset that loses its partner this way is no superset.
3. **The line** is now "Same exercises, with your latest sets", also in the release bullet, README and `PARITY.md`. Retaken: `training-sessions-repeat-after-` 360x780, 390x844, 440x956, dark-390x844, and the GIF (the line can be read in it). The other pictures do not show the line.

| Check | Result |
| --- | --- |
| Build with type check, eslint, prettier | pass |
| Related web tests, 9 files | 131: 126 passed at first; the 5 new type tests looked for the title in the wrong element, fixed, then `AppRepeatWorkout` + `repeatWorkout` 29 passed |
| 2 mutations (type not passed, second row's sets dropped) | each caught |
| Native typecheck; training, home, workout and loggerState tests | exit 0; 91 passed |
| `git merge-tree` with #684 and #688 | no conflict (tests not run merged again) |
| In the app, repeated and finished: push exercises saved as Upper, own type, archived built-in, archived own type, merged pair | all saved (201); types Upper, Arms day, Push (guessed), Push (guessed), Other |

Not driven: Up next with merged exercises (unit test only), a type missing from the account's list (App test only; the server archives a removed type).

## Added after the first hand-back: supersets are kept
- **Repeat workout** starts the session's supersets again, each under a new group id. `sessionTemplateFromWorkout` names each exercise's group (optional field `supersetGroup`); the logger's `templateMovements` groups the rows through a new pure function, `withTemplateSupersets` in `workoutSupersets.ts`.
- **Up next** keeps them too when it starts from the last workout: it is the same line of code. A planned split day, or exercises saved to the type, name no groups, so the plan wins.
- **Also reached by the same code:** a cardio start from the last cardio workout, and switching a live workout's type to that type's last session. The stand-in list picked from several workouts gets no groups.
- **Never a group of one.** An archived exercise (`hidden` in the code) starts on its own and the rest of its group stays together if two or more are left. It is still started, as before; only its group ends.
- **The app drive caught a bug the tests had missed.** The first version read "archived" from the workout's own copy of the exercise, which still said "not archived" after archiving, so that pair stayed grouped. It now reads the exercise list, and the App test uses the stale copy.
- **Native ignores the field:** it starts every exercise on its own. Recorded in the Repeat line of `mobile/PARITY.md`, the only file changed there. Calling `withTemplateSupersets` in its `loggerState.ts` would close the gap.

| Check for this addition (final code unless said) | Result |
| --- | --- |
| `npm run build` (with `tsc -b`), eslint, prettier | pass |
| AppRepeatWorkout (10), repeatWorkout (7), workoutTypeSwap (11) | 28 passed |
| 13 more related web test files | 130 passed |
| 4 mutations (archived ignored, group of one, mixed pick grouped, no groups named) | each caught |
| Native typecheck | exit 0 |
| Native tests, 8 related files (run while the web build was running) | **250 passed, 2 failed**; see below |
| `AppExerciseSwap`, "asks every time, from every type to every other" | **times out at its own 30 s limit**, on `develop` too; passed run alone in the merged tree |
| Merge with #684 and #688, each and both together | no conflict; 119 of 120 tests in 8 files (the one is that timeout), type check exit 0 |

- **Native failure 1:** `swapMachine.test.tsx` (`toastShowing is not a function`) fails the same way on `develop`, 2 of 2.
- **Native failure 2:** `exercises.test.tsx`, "a toast sits above the weekly sets shelf", failed once, then passed 3 of 3 on my branch and 2 of 2 on `develop`. It checks a toast's position, which this change does not touch.
- **Not run:** the full native suite (too slow at this load, stopped), the logger bench (the logger file changed, but only what runs once at a start, not ticking or adding a set), the wrap check again (the grouped card is the existing design).
- **Driven in the app** at 390x844: a pair, a group of three and a pair with an archived exercise. Right groups, same after a reload, "Up next" moves to the partner after the first tick, and the server saved the same groups at Finish. Up next kept a pair on two accounts without a plan, and left a planned day as planned.
- **Pictures:** `logger-repeat-superset-before-390x844.png` (this branch before the addition) and `logger-repeat-superset-after-390x844.png`.
- **Seen, not changed:** the superset label is pale purple on pale lavender in light mode and hard to read. Existing design.

## What changed
- An open session card in Training has **Repeat workout** on its own full-width row under the exercises, above Export / Resume / Edit / Delete. Under it: "Same exercises, with your latest sets".
- It starts a new workout today: same exercises, same order, nothing ticked, not linked to the old session.
- While a workout is live the same button reads **Open current workout** and opens that one. Nothing is ever replaced.
- Also in the "All workouts on this machine" list (same card; native has it there too). Not on friends' sessions (native has none there), nor on a session still being sent.
- No server work. No `mobile/` source file changed.

**Which weights:** the newest ones, by the native rule. Each exercise takes the sets of its own latest session, not those of the session repeated. That is why the line under the button is there.

## Files
`frontend/src/RepeatWorkoutButton.tsx`, `repeatWorkout.css` (new), `HistoryWorkoutCard.tsx`, `HistoryScreen.tsx`, `App.tsx` (`startTemplate`, now also used by Home's identical inline code), `appStyles.ts`, `WorkoutLoggerScreen.tsx`, `trainingSummary.ts`, `workoutSupersets.ts`, `workoutTypeSwap.ts`; tests `AppRepeatWorkout.test.tsx`, `repeatWorkout.test.ts` (new), `SharedWorkoutHistory.test.tsx`, `workoutTypeSwap.test.ts` (one test added to each); `frontend/release.json`, `docs/RELEASE-NOTES.md`, `README.md`, `mobile/PARITY.md` (one line after "Training: Sessions"). The rule for exercises and weights was already shared; nothing was copied or extracted.

## Checks (first hand-back, at `c60223db`)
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
- Not run then: mobile typecheck and Jest (now run, see above), backend tests (no backend change), full suites (AGENTS.md).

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

## Known gaps (native behaves the same, from its code)
1. **Name not kept.** The new workout is named after its type ("Pull A" becomes "Pull workout"). CHANGES' challenge 1 says native keeps it: its button passes the name, but `WorkoutProvider.start` never reads it.
2. **Exercise and set notes, RPE, partial and assisted reps are not carried.** Supersets now are, on the web only.
3. **Set count can differ from the session repeated.** It follows each exercise's latest session, and `latestExerciseSets` adds sets when that one had fewer working sets than the one before.
4. **More than 20 exercises:** nothing special is done, as you asked. The server's default limit (`exercises_per_workout`) refuses the new workout at Finish with "This workout couldn't be saved." and no reason. Nothing is lost (Review workout), but Repeat makes it easier to reach. I raised the limit on my copy to create the 25-exercise session, then put it back.
5. **Native only: type.** It works out every built-in type from the exercises, and starts an archived custom type, which Finish then refuses (from its code).

## Found, not caused by this change (reproduced on the base)
- **False "Workout sync conflict"** when the page reloads before the server's answer to a new workout arrives. Same on the base with Up next. Hold back the answer to `PUT /api/active-workout`, then reload: `/tmp/relay-review/repeat-workout/lost-answer.mjs`. Worth its own task.
- Starting from Training shows Home behind the opening workout sheet, for every start.

## For the lead
- PR #676 (`epic-bell-gy9gat`) conflicts in `docs/RELEASE-NOTES.md`: its picture and this first bullet are added at the same spot. Keep both, picture first.
- Commit 2ac3fcea alone fails the type check (test files); c60223db fixes it. In 392ed332 an archived partner stays grouped; 00b8d8ba fixes it.

## What a reviewer should attack
- Any way to lose or replace a live workout: two tabs, two devices at the same second, sign-out in between.
- Waiting for fresh training: the exercise list is fixed at the tap, so an exercise merged elsewhere during the wait would start blank (reasoned, not tested).
- Repeat beside Resume on today's session: are the two clear?
- An archived exercise is still started, but alone. Is that what people expect?

## Pictures (`/tmp/relay-review/media/repeat/`)
Recommended: `training-sessions-repeat-before-390x844.png`, `training-sessions-repeat-after-390x844.png`, `logger-repeat-started-after-390x844.png`, `training-repeat-workout-330x715.gif` (1.9 MB, real recording), and the pair `logger-repeat-superset-before/after-390x844.png`. Also 360 and 440, dark at 390, and `training-sessions-repeat-live-after-*`. Before and after are from the same day and data.

## Draft PR text
**Title:** Repeat a past workout, supersets included

### What changed and why
Open a past session in Training and choose **Repeat workout** to start it again today: same exercises, order, supersets and workout type, your latest sets filled in, nothing ticked. The phone app already has the button and the rule was already shared; the web had no button for it. While a workout is running the button opens that one instead, so nothing is replaced. Sets come from each exercise's latest session, which can be newer than the one repeated, so the line under the button says so.

Supersets are now also kept when Up next, a cardio start or a workout type change starts from your last workout. A planned split day still starts as planned. An archived exercise starts on its own, and a superset is never left with one exercise. If the saved type has since been archived, the type is worked out from the exercises. Two exercises merged into one since then start once, with the sets of both; before, that workout could not be saved. The merged-exercise fix is in shared code, so it also reaches Up next and the phone app.

### How it was verified and how to try it
Unit and app tests cover order, latest sets, nothing ticked, the workout type (kept, archived, removed), merged exercises, supersets (pair, group of three, archived partner, planned day), a live workout here or from another device, one left running, double tap, Back, and waiting for the latest training. Tried in the running app with isolated sample accounts: the button at 24 sizes from 320 to 1440 px, light and dark, offline and on a slow connection; supersets at 390x844 through to the saved workout. The wrapping check of Sessions found nothing new. The native typecheck passes.

To try it: Training > Sessions, open a session with a superset, Repeat workout.

### Risks
Low: no server or stored-data change. Up next now starts grouped where it used to start ungrouped. The workout's name and notes are not carried over, as in the phone app. A session with more exercises than the server's limit (20 by default) can be repeated but not saved until some are removed.

### Android and iOS
The merged-exercise fix reaches the app through shared code; its typecheck and related tests pass, but it was not tried on a device. Suggestion, not tested on Android/iOS: the app could keep supersets and the workout type with the same shared functions, show the same line under its button, and keep the session's name, which its button already passes on.

Platforms: web (mobile gap recorded in mobile/PARITY.md)
