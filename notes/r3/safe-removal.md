# A1: Removing an exercise never loses training

Branch `feature/safe-exercise-removal` (worktree `/home/user/wt/safe-removal`), 3 commits on `6b2d36a1`, last `946e0979`. Not pushed. Version stays 1.5.0.

## What changed
- **The fault.** Removing one exercise of a pair left the other in a superset of one. The server refused that workout (422 "A superset must contain at least two exercises."), so Finish failed. Reproduced on the base first, online and offline.
- **One rule, `dissolveLoneSupersets`** (`frontend/src/workoutSupersets.ts`), ends a superset left with one exercise. Used when an exercise is removed, when a workout is finished, when a draft is reopened or merged from another device, when a partner's exercise is removed in Train together, and by the type change, which had its own copy.
- **Server.** `TrainingWorkoutCreate` ends such a superset before the workout is compared or stored, so installed apps save too and the same save sent twice still matches. The refusal in `tracker.py` could no longer be reached and is gone.
- **Undo** (`frontend/src/movementChanges.ts`) reverts only the one change: removing, swapping, or switching to a type's exercises. Sets ticked and exercises added since stay. Before, Undo after a swap put the whole old list back.
- **Question** "Remove Back Squat?" only when the exercise has logged sets; toast "Back Squat removed" with Undo for 5 seconds. Also when editing a saved workout.

## Tests
| Command | Result |
| --- | --- |
| `npx tsc -b`, eslint and prettier on changed files, `npm run build` | passed |
| `ruff format --check backend`, `ruff check backend` | passed |
| pytest: test_active_workouts, test_workout_save_sessions, test_workout_auto_save; test_client_versions, test_train_together and test_tracker with `-k "superset or workout"` | passed |
| vitest, 16 changed and related files | 389 of 395 at first; the other 6 passed on a rerun, see below |
| mobile: typecheck; jest in `workout` and `train` | typecheck passed; 415 of 420, see below |

- **5 vitest failures were caused by this change.** The helper `expiredSuggestions` in `AppWorkoutRecovery.test.tsx` kept one exercise of a pair, a superset of one, which a reopened draft now ends. I set its key to null; the assertions are unchanged. Please check that you agree.
- **1 vitest failure is a time limit:** "asks every time, from every type to every other" has its own 30 s and needs more on this busy machine. It passed with the limit raised for one run; the file was restored.
- **3 mobile tests fail the same way on the base commit** (two in `savedWorkouts.test.tsx`, one in `swapMachine.test.tsx`). I did not look for their cause. 2 more failed under load and passed when run alone.
- I did not run the full suites; CI does.

## In the running app (sample accounts)
| Flow | Base | This change |
| --- | --- | --- |
| Remove one of a pair, finish online | 422 | 201 |
| The same offline, then reconnect | 422 | 201 |
| Group of three: remove one (online), remove two (offline) | not run | 201 |
| Server saves, the answer is lost, the phone sends again | not run | one workout, 201 |
| A workout already under way with a superset of one | not run | 201 |
| Two offline phones each remove a different one of three | not run | 201 |
| Edit a saved workout: remove, Undo, remove, save | not run | 200 |
| Undo after a removal and after a swap, with a set ticked in between | not run | the tick stays, the superset is back |

- **Sizes:** question and toast at 27 sizes (all in the brief, 320 to 440 in steps of 10, 1440x900), light and dark, including the longest names in `sample-edge`: nothing off screen, no sideways scroll.
- **Wrap check** (`logger`, sample-regular): 2 new and 1 wider against the baseline file, but the base commit gives exactly the same today at 320, 344 and 360. This change adds none. It does not cover the new question or toast; the size sweep does.
- **Console:** the 404 on `sample-edge` is a friend's workout photo; the base answers 404 for the same address. No other errors while online.

## Speed
No clear slowdown, but Add set is not fully settled.

| `sample-heavy`, median (range) | Base | This change |
| --- | --- | --- |
| Tick a set, tap to shown, 4x slowdown | 416 ms (278-632, 18 taps) | 412 ms (283-1008, 18 taps) |
| Add set, tap to shown, 4x slowdown | 410 ms (290-508, 9 taps) | 451 ms (294-635, 9 taps) |
| Tick, script CPU time | 128 ms (102-151) | 118 ms (102-144): -4.3%, 95% range -9.3 to +1.2, 25 pairs |
| Add set, script CPU time | 88 ms (67-118) | 86 ms (63-119): -0.2%, 95% range -3.9 to +3.7, 68 pairs |
| Add set, all main-thread CPU time | 166 ms (125-258) | 174 ms (119-227): +2.5%, 95% range -2.5 to +7.6, 68 pairs |

- **Ticking:** no slower by either measure.
- **Add set:** the tap median is 10% higher here and 5 of 7 matched pairs lean that way, but there is one tap a run, the ranges overlap and pairs differ by -32% to +80%. Script time over 68 pairs shows no difference. A rise of up to about 7% in total CPU time cannot be ruled out.
- **Suspected cause:** none found. On Add set the change adds one short search of the exercise list per render and, once a set is logged, one run of the superset rule when the automatic save is prepared. For 20 exercises that rule takes 0.6 microseconds without supersets and 9 microseconds with all of them in pairs (`rulecost.mjs`, normal speed), far too little to explain 41 ms.
- **Method:** 9 single passes of `bench.mjs` a side in the timing lane, taking turns, plus `cpu.mjs`, which reads the page's own CPU time (Chrome's thread clock, no slowdown) so a busy machine matters less. The machine was busy (load 20 to 60). Runs crossed midnight; the two halves of each matched pair ran one after the other. A last focused Add set run was cancelled in the queue on the lead's request. The last run (28) has no base partner.

## Known gaps
- **Saving an edit to an old workout while offline** shows "Failed to fetch". The edit stays open and saved once online. Such edits are not queued; this change does not touch that.
- **Early Undo misses.** In the first screenshot run, Undo did nothing at two sizes. The likely cause is my script pressing a button whose toast had just closed, but I never caught that directly. Afterwards 15 of 15 presses on a visible Undo worked, also with sync answers held back 2.5 s, and so did every later run.
- **Very long names:** the toast stops at three lines, so on a narrow phone "removed" can be cut off. The question's title stops at two lines.
- **Native app:** gains the finish, reopen and partner fixes through shared modules. Its Undo still puts the whole list back; recorded in `mobile/PARITY.md`. Its "Superset with…" can still pull an exercise out of another pair; the leftover ends at finish or reopen.

## What a reviewer should attack
- `undoMovementChange`: swap, then log, reorder or regroup, then Undo.
- Ending a superset when a draft is reopened: one phone may regroup while another removes.
- The validator changes what the server stores compared with what was sent; `base_revision` and `active_workout_revision` repeats are tested.

## Evidence
- Pictures, before and after, all from 23 December: `/tmp/relay-review/media/safe-removal/` (`logger-removed-*`, `logger-remove-question-*`, `logger-undone-*`; 360x780, 390x844, 440x956, and dark at 390x844).
- Scripts and logs: `/tmp/relay-review/safe-removal/`.

---

# Draft PR text

**Title:** Keep training safe when an exercise is removed

## What changed and why
Taking one exercise out of a superset pair left a superset of one, and the server refused the whole workout, so it could not be finished. A superset left with one exercise now ends, on the phone and on the server, so installed apps save too.

Removing an exercise with logged sets asks first, and every removal offers Undo for 5 seconds. Undo after removing or swapping an exercise now reverts only that change and keeps sets ticked since.

## How it was verified and how to try it
Start a workout, group two exercises, tick a set, remove one from its menu, press Undo, remove it again and finish. Checked online, offline, with a lost answer, with two phones, and when editing an old workout. New tests cover the rule, Undo, sending the same save twice, and the automatic save of an abandoned workout.

One existing test helper changed: `expiredSuggestions` in `AppWorkoutRecovery.test.tsx` held a superset of one by accident. Its assertions are unchanged.

## Risks
- The server now stores such an exercise on its own instead of refusing the workout.
- Reopening a workout in progress ends a superset of one it may hold.

## Android and iOS
Suggestion, not tested on Android/iOS: the shared fixes for finishing, reopening and training together reach the app. Its Undo still restores the whole list and could use `undoMovementChange`.

Platforms: web (mobile gap recorded in mobile/PARITY.md)
