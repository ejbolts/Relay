# C7. A first workout that counts

Branch `feature/first-workout-counts`, folder `/home/user/wt/first-workout`, stacked on A3 (`feature/bigger-set-rows`, 3dd8d9e9, its newest head at 15:22 UTC). Head daee38b7, pushed. No pull request opened.
**Done:** build, review, fixes after the review (below). **Left:** nothing. **Next:** C8 on `feature/one-number-one-meaning`.

## Fixed after the review
- **Cardio starts with a normal set** (`createWorkoutSet`, shared by both apps). Its rows never show a set type, so the first run was saved as a warm-up nobody could see
  and earned no record. The rule for the set after a lone warm-up now leaves cardio out. Two sessions of runs, 5 + 1 km, then 10 + 1.2 km: C7 as reviewed said
  "Distance PR 1.2 km"; now 10 km, with duration, fastest 5 km and fastest 1 km. Both new tests fail on the old code.
  Saved sessions are not touched. An unfinished workout from an older release keeps its hidden warm-up, and a set added to it copies that, so it stays as it was.
- **Larger text.** The reminder's buttons wrap. My first version of this was wrong: at 200 % the tall buttons, which stay at the bottom, covered the message. Now they
  come after it when there is little room. Measured at 100 to 200 % and 320, 360, 390, 440, 780x360 and 1440: no button label cut, message in view on opening.
- **Unticked sets:** "1 set isn't ticked and won't count." in the reminder. It counts entered sets of the whole workout.
- Comment in `workingSetCheck.ts` corrected; the two dates I had changed by accident in existing recovery tests are back.

## What changed
1. **The set after a lone warm-up is a working set.** A new exercise still starts with one warm-up (the owner's choice). "Add set" after it now gives set 1, with
   the same weight and reps, instead of a second warm-up. Shared rule: `workoutSetInsert.ts`, so the native app gets it too.
2. **The reminder "No working sets" can count them.** New main button "Finish as working sets". Only ticked sets of the exercises it names change
   (`countWarmupsAsWorking` in `workingSetCheck.ts`). "Finish anyway" is now "Finish as warm-ups"; "Keep working out" stays and still has the focus.
3. **"Add high rep set?" knows what is usual.** It asks above 20 reps only when that is also more than 1.5 times the most reps of a set in this workout or the
   exercise's last three sessions (`usualExerciseReps` in `setEntryConfirmation.ts`). The question about very heavy weights is unchanged.
4. **Settings says what None means:** "The timer only starts after sets that have their own rest." Only while Default rest is None. None stays the default.

## Where I differ from the proposal, and why
- **Three sessions, not one.** With one, somebody who does calf raises heavy on Monday and light on Thursday is still asked every Thursday.
- **"Finish as working sets", not "Count as working sets".** Beside "Finish as warm-ups" the other wording did not say that it finishes too.
- **"New exercise" means: the card holds one warm-up and nothing else.** An exercise with working sets in its history opens with those sets. One only ever logged as
  warm-ups opens with one warm-up, and gets the same rule: so a beginner who already saved such a session is not stuck in it.
- The reminder's buttons are stacked on wide screens too: three long labels do not fit on one line.

## Results
First workout on `sample-new`, three new exercises, three sets each: type, tick, Add set, tick, Add set, tick.
| | A3 | Now |
| --- | --- | --- |
| Saved sets (W warm-up, S set) | WWW, WWW, WWW | WSS, WSS, WSS |
| Finish popup | Sets –, Volume – | **6 sets, 2,440 kg** |
| Home, sets per muscle | "No working sets logged yet this week." | Glutes, lats, chest and quads 2 each |
| Training | 1 workout, no sets | 1 workout · 6 sets · 2.4 t |
| Profile | 1 workout | 1 workout; its row says 6 sets, 2.4 t |
| One set per exercise, main button of the reminder | WWW saved, Sets – | **3 sets, 1,220 kg** |

Calf raises on `sample-regular` (usually 9 to 12 reps), two workouts with four sets of 25, then 100 typed on a bench press set of 6:
| Questions | A3 | Now |
| --- | --- | --- |
| First workout with 25 reps | 4 | **1** |
| Second workout | 4 | **0** |
| 100 reps typed on the bench press | asked | asked |

## Rewards
No server file changed. A border or badge counts working sets, and this change only turns would-be warm-ups into working sets, so nothing earned can be lost.
Saved workouts are not touched.
A live cardio set used to count nowhere. Like a session from the Cardio screen it now counts in cardio records and in the set counts that include cardio (heatmap, weekly days).
Read in the code, not compared on screen; the finish popup shows "Sets –" for cardio as before.

## Native app
No `mobile/` source or test changed. Rule 1 reaches it at once. Rules 2 to 4 need a screen change there and are one line in `mobile/PARITY.md`.
After the fixes: loggerState and finishReview 17 of 17, 6 cardio tests of the logger folder, typecheck fine. Before them:
Jest: loggerState, exercises, finishReview (38 of 38), and the 8 tests of the editor, logger tools, sync and Train together that add sets: all pass. Typecheck: fine.

## Commands
- `npx tsc -b` and `npm run build`, `npx eslint` and `npx prettier --check` on the changed files: fine, on the final code.
- Vitest, 12 files (the four rule modules, Default rest, dialogs, logger controls, recovery, rep target, machine photos, Train together, finish summary): 329 of 330 passed;
  the last was my own new test looking in the wrong place. Fixed; recovery and the rule tests then ran again on the final code: 212 of 212.
- After the fixes: 6 rule files 86 of 86; AppWorkoutRecovery 187 of 187, AppExtraReps and AppCalendarDays 10 of 10; eslint, prettier
  and `npm run build` fine. After the last change, which is CSS only: `vite build` and the browser measurements above.
- merge-tree against every open branch at 11:05 UTC: no conflict that A3 does not have already. (A1 and #693 had one in WorkoutLoggerScreen.tsx; I moved my line.)
- Not run: full suites (CI's job), wrap-check (no text of a listed screen changed except the reminder and the setting, measured by hand at 320 to 440, 690 and 1440),
  the tick bench: the machine had a load of 30 to 60 whenever I looked. The only added work on a tick is reading the sets of at most three sessions.

No console errors in any of the runs above (three core sizes, both sides). A few runs stopped because a screenshot timed out under load; those were run again, except the
last one (390 px on the final build, after the same run at 360 px was fine). Light and dark looked at for the setting; the other pictures are dark.
Scripts: `/tmp/relay-review/first-workout/` (`run.mjs`, `reps.mjs`, `settings.mjs`, `servers.sh`).

## Known gaps
- The first set of a new exercise stays a warm-up, so a beginner's three sets count as two. The tip "Warm-up or working set?" says how to change it.
- A workout that saves itself after being left running does not ask, so an exercise with one set stays a warm-up there.
- At 175 to 200 % text on a narrow phone the popup's own title "No working sets" runs into the close button. That is the shared popup header, not changed here.
- The reminder counts all exercises it names, or none. To count only one: Keep working out, then tap W.
- If a wrong 100 is confirmed and saved, up to 150 reps of that exercise are not questioned for its next three sessions.
- Holds (a 60-second plank typed as 60 reps) are asked once, then not again. A timer for holds is another change.

## What a reviewer should attack
- The save after "Finish as working sets": it first draws the changed sets (`flushSync`), then finishes through a ref. Check a refused save, Train together, and a resumed workout.
- Somebody who wants two warm-ups on a new exercise has to change the second one; the third then copies it.
- Is 1.5 times right? 22 reps after 15 is not asked, 23 is.
- Cardio now counts: see the next line under Rewards for the set counts that go up by one per new live cardio exercise.

## Best pictures (`/tmp/relay-review/media/first-workout/`, each `-before-` and `-after-` at 360x780, 390x844, 440x956)
1. `workout-logger-first-exercise-…`  2. `finish-popup-first-workout-…`  3. `home-after-first-workout-…`  4. `training-after-first-workout-…`
5. `finish-reminder-only-warm-ups-…`  6. `workout-logger-usual-high-reps-…`  7. `settings-default-rest-none-…`

## Pull request text
**Title:** A first workout that counts

**What changed and why**
On a new exercise the first set is a warm-up, and Add set copied that. A beginner's three sets were all saved as warm-ups: no sets, no volume.
- The set you add after that first warm-up is now a working set. The first set is still a warm-up.
- If an exercise only has warm-ups when you finish, you can save them as working sets with one tap. The reminder also says how many sets you didn't tick.
- A new cardio exercise starts with a set that counts, so a first run can earn records. Before, it was saved as a warm-up you couldn't see.
- "Add high rep set?" no longer asks about reps that are normal for you on that exercise. It still asks when you type 100 instead of 10.
- Settings now says what Default rest None does. None is still the default.

This goes on top of "Bigger set rows", which must be merged first.

**How it was verified and how to try it**
I logged a whole first workout on an empty sample account, before and after: 0 sets and no volume before, 6 sets and 2,440 kg now, the same on Home, Training and
the profile. Calf raises at 25 reps asked 8 times in two workouts before, and once now. Two sessions of runs now give a 10 km distance record.
The reminder was checked from 320 px wide and up to 200 % text.
To try it: on a new account start an empty workout, add an exercise, log a set, tap Add set twice, and finish.

**Risks**
If you want two warm-ups on a new exercise, change the second one to a warm-up. The third set then copies it. Workouts you already saved do not change, and no border or
badge can be lost.

**Android and iOS**
The two rules for new sets (strength and cardio) are in shared modules, so the app gets them with its next build. The rest is only on the web for now and is listed in `mobile/PARITY.md`.
Suggestion, not tested on Android/iOS: add "Finish as working sets" as a third choice in the app's own alert.

**Platforms:** both for the new sets; web for the rest (mobile gap recorded in mobile/PARITY.md)
