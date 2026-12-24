# A1: Removing an exercise never loses training

Branch `feature/safe-exercise-removal` (worktree `/home/user/wt/safe-removal`), 5 commits on `6b2d36a1`, last `c22f7dec` (the final build), pushed. `develop` is still at that base commit. Version stays 1.5.0.

## Fixes after the independent review
1. **Lost answer, then Undo** (`activeWorkoutSynchronizer.ts`, both apps). While a save has no answer, the sync reads the server before it sends or compares. If the server holds exactly what this phone sent, that becomes the new base and later changes go on top. It uses the notes `unansweredDraftSaves.ts` already keeps, so it survives a reload, in the native app too, with no change in `mobile/`.
   - It must also run when more was changed after the Undo: with one more set ticked, the server's merge would still drop the exercise.
   - **The disputed test** (`unansweredDraftSaves.test.ts:111`, 3 or 4): 4 is right when the server can be read, because the server accepts only its current revision; 3 costs a refusal and a second send. 3 is right when the phone is offline, which is what that test says it is about, but its `read` still worked. I made the phone in the test really offline and left every assertion as it was. It passes on the old code too. A new test covers the readable case (4).
   - **Thought through and tested:** another phone's edit wins or merges as before; a workout ended elsewhere stays ended; one finished here is left to the queue; discarding works; several lost answers in a row; another account on the phone; a save that never arrived; no server for four attempts (one request each).
   - **Old servers:** nothing new is asked of the server.
   - **Limit:** if another phone's edit was merged with the lost save, the server's copy is no longer only ours and is taken as before.
2. **Race with another phone's edit** (`WorkoutLoggerScreen.tsx`). The logger now keeps one always-current list, and removing, swapping and changing type work from it. I found a second fault here, also on the base: a change made in the same moment as another phone's edit was shown but not stored until the next change. Fixed.
3. **Undo after adding the exercise again.** The old row comes back when nothing is logged on the new one. If something is, the new row stays and takes over the old row's logged sets with their machines.
4. **Test that raced the 2.5 s toast:** the swap and removal tests now stop the clock before the toast appears.
5. **Late tap on Undo** (`Toast.tsx`, a few lines): a toast stays at least 1 second after a press, hover or focus ends. Applies to every toast.
6. **Small ones:** focus returns to the exercise's menu button after Keep, Escape, phone Back and a tap outside. Names over 36 characters are shortened so "removed" shows. At 200% text the question's title gets its own line on screens at least 704 px tall.

My own fix for 2 first broke something: Remove fired twice in one go replaced the Undo with an empty one. The reviewer's `dialog.mjs` caught it. Fixed for removal and the type change (which could also add an exercise twice), with tests.

| Repeated on the final build | Result |
| --- | --- |
| `lost.mjs` remove and swap | exercise, both sets and superset stay on phone and server |
| `lost.mjs` set, and lost answer + Undo + reload (`rev/lostreload.mjs`); on the build before the double-tap fix | the same |
| `race.mjs` | the other phone's set `*77` is kept |
| `late.mjs`, real touches from 60 to 4980 ms | 14 of 14 undone |
| Early Undo misses, waiting on the screen, 360x780, 390x844, 440x956 | none: 4 of 4 back on this build, 0.6 to 1.0 s after the tap; 3 of 3 at 390x844 on the build before, 0.7 to 1.5 s |
| Random sequences of changes with Undo (the rule alone, not the app; its file has not changed since) | 180,000, no logged set lost (the old rule lost some in 838 of 60,000) |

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
| vitest, changed and related files (25 files) | all passed; one only with its own time limit raised, see below |
| mobile: typecheck; jest in `workout` and `train` | typecheck passed; 422 of 425, the 3 fail on the base too |

- **One existing test helper changed.** The helper `expiredSuggestions` in `AppWorkoutRecovery.test.tsx` kept one exercise of a pair, a superset of one, which a reopened draft now ends. I set its key to null; the assertions are unchanged. Please check that you agree.
- **A time limit:** "asks every time, from every type to every other" has its own 30 s and needs more on this busy machine. It passed with 180 s in a temporary copy, since deleted. The App tests ran with a 60 s limit instead of 5 s, for these runs only.
- **The new tests fail on the previous code:** 15 for the lost answer, 5 for the race, the focus and the late tap.
- pytest was not run again: no backend file changed since.
- **3 mobile tests fail the same way on the base commit** (two in `savedWorkouts.test.tsx`, one in `swapMachine.test.tsx`). I did not look for their cause.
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
Not measured again after the review fixes, as asked. With no lost answer, a sync does one more small storage read.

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
- **Early Undo misses.** Not seen again. The exercise can take up to 1.5 s to show on this machine, so my old 1.5 s check may simply have looked too early; I cannot prove that was the cause.
- **Very long names:** at 130% text and more, "removed" can still be cut off on phones, because every toast stops at three lines. On screens under 704 px tall the question's title stays squeezed at 200% text, to keep the message in view.
- **Native app:** gains the lost-answer, finish, reopen and partner fixes through shared modules. Its Undo still puts the whole list back; recorded in `mobile/PARITY.md`. Its "Superset with…" can still pull an exercise out of another pair; the leftover ends at finish or reopen.

## What a reviewer should attack
- The new read before a send in `activeWorkoutSynchronizer.ts`, above all finishing while it waits.
- `setMovements` in the logger: it now runs each change at once on the current list.
- `undoMovementChange`: swap, then log, reorder or regroup, then Undo.
- Ending a superset when a draft is reopened: one phone may regroup while another removes.
- The validator changes what the server stores compared with what was sent; `base_revision` and `active_workout_revision` repeats are tested.

## Evidence
- Pictures, before and after, all taken again on 24 December, without the ring around ×: `/tmp/relay-review/media/safe-removal/` (`logger-removed-*`, `logger-remove-question-*`, `logger-undone-*`; 360x780, 390x844, 440x956, and dark at 390x844).
- Scripts and logs: `/tmp/relay-review/safe-removal/`.

---

# Draft PR text

**Title:** Keep training safe when an exercise is removed

## What changed and why
Taking one exercise out of a superset pair left a superset of one, and the server refused the whole workout, so it could not be finished. A superset left with one exercise now ends, on the phone and on the server, so installed apps save too.

Removing an exercise with logged sets asks first, and every removal offers Undo for 5 seconds. Undo after removing or swapping an exercise now reverts only that change and keeps sets ticked since.

A weak connection could also lose an undone removal: the save arrived, its answer did not, and the phone then took its own old save for another phone's edit. It now recognises its own save.

## How it was verified and how to try it
Start a workout, group two exercises, tick a set, remove one from its menu, press Undo, remove it again and finish. Checked online, offline, with a lost answer, with two phones, and when editing an old workout. New tests cover the rule, Undo, sending the same save twice, and the automatic save of an abandoned workout.

Two existing test helpers changed. The phone in `unansweredDraftSaves.test.ts` is now really offline, as its comment says. `expiredSuggestions` in `AppWorkoutRecovery.test.tsx` held a superset of one by accident. All their assertions are unchanged.

## Risks
- After a save without an answer, the sync reads the server once before it sends again.
- Every toast now stays at least a second after a press ends.
- The server now stores such an exercise on its own instead of refusing the workout.
- Reopening a workout in progress ends a superset of one it may hold.

## Android and iOS
Suggestion, not tested on Android/iOS: the shared fixes for lost answers, finishing, reopening and training together reach the app. Its Undo still restores the whole list and could use `undoMovementChange`.

Platforms: web (mobile gap recorded in mobile/PARITY.md)

## Outside review, round 2 (PAUSED: usage limit, 24 Dec; nothing fixed yet)

**State:** only the reviewer's test is committed and pushed on `feature/safe-exercise-removal` ("Test an undone removal that a second device's save hides"). It fails on purpose, so **Frontend checks on #688 is expected to be red until the fix is pushed**. No fix is written. #693 is unchanged in this round (head `86f7e8cb`); its patch has been read, not applied.

**Failed before:** `688.patch`, `frontend/src/activeWorkoutLostAnswer.test.ts`, "keeps an undone removal or asks when a second device adds a set after the lost reply": `expected [ 'curl 12,10', 'press 5' ] to include 'squat 8,8'`; 1 failed, 18 passed. Passes now: nothing new.

**Cause:** the phone merges from the draft it last agreed with the server (B). If a save D arrived without an answer, the right base is D. `drain()` in `frontend/src/activeWorkoutSynchronizer.ts` notices this only when the server's copy is exactly one of its own saves. After another device's save it is a mix, so the phone uses B: an undone removal looks "unchanged here", and `merge` in `backend/app/active_workouts.py` takes the removal.

**Design (decided, not built)**
1. Why not on the phone alone: the phone cannot tell "arrived" from "never left". A strict phone-only rule would ask in the most common case too (a save that never left while another device saved something).
2. Every PUT carries `save: {device, number}`. `device` is a new id per synchronizer instance (`deps.newId()`), `number` counts up in memory. No device id kept across app starts, so copied phones and two tabs do not clash.
3. The server keeps a list `[device, number, revision]`, last applied save per device, newest last, about 40 entries, in a new nullable JSON column of `active_workout_sync` (migration). It is written in the same UPDATE as the draft, also when the sent draft equals the stored one (no new revision then). A refused save is not recorded. A save whose number is not newer than the recorded one is not applied again: answer with the current copy, `conflict: false`.
4. A phone with unanswered saves U also sends `unanswered: {base: B, saves: [{device, number, draft}]}`. Server picks the base, newest first: recorded and at a revision above `change.revision` -> that draft; recorded at or below it -> B; recorded number higher than the listed one, or no draft kept -> conflict; none recorded -> B, but conflict if the list is full and its oldest entry is newer than `change.revision`. When it applies a save it also marks the listed ones as done, so a late one cannot arrive afterwards. If the sent draft equals the picked base: nothing changed here, answer the current copy without conflict.
5. When the server has moved on and its copy is not clearly the phone's own, the phone sends `base: null`. An OLDER server always answers that with a conflict, so it asks instead of losing. This also applies when the phone looks "in step" (today it just takes the server's copy; that is the loss).
6. "Clearly its own": equal to the NEWEST unanswered save, or equal to any of them at exactly one revision above the base. Otherwise the server decides.
7. Notes (`frontend/src/unansweredDraftSaves.ts`): keep drafts plus ids, not only signatures; read old notes (`signatures`) as drafts without an id. Do not drop repeats (a repeat has its own number). Clear only on an answer WITHOUT a conflict, or when the person takes the other version. Today a conflict answer clears them; if the app then closes before the choice, the next start would lose silently.
8. No change under `mobile/`: its PUT passes extra fields on (`WorkoutProvider.tsx` ~1337), but `snapshotOf` (line 450) drops extra fields from reads and answers. So the server must decide inside the PUT.

**Neighbouring cases, what must happen** (each to be tested)

| Case | Result |
| --- | --- |
| Save arrived, change undone, others saved since | keep both |
| Save arrived, change kept, others saved since | take theirs too, no question |
| Save never arrived, undone or kept, others saved | ordinary merge from B, no question |
| Several unanswered saves, any of them arrived | base is the newest that arrived |
| App closed and opened in between | same, from the stored notes |
| Edited set, swapped exercise, superset, order undone | as with a removal |
| Same field changed on both devices | ask |
| Other device ended the workout; undone change here arrived before | ask |
| Same, but the save never arrived and nothing else changed here | ended, no question |
| Other device removed it on purpose, save here never arrived | stays removed |
| Older server | ask whenever it is not clear |

Two existing tests in `activeWorkoutLostAnswer.test.ts` pin today's loss and must change with the fix: "takes another device's edit, as without a lost answer" and "leaves a workout ended on another device ended".

**Next commands**
1. `cd /home/user/wt/safe-removal && git status && git log --oneline -3`
2. Migrations: `ls backend/migrations/versions | tail -4`, and see whether other open branches add one: `for b in $(git branch -r | grep -v HEAD); do git diff --name-only --diff-filter=A 6b2d36a1...$b -- backend/migrations/versions; done` (not checked yet; two heads would clash).
3. Server: `backend/app/active_workouts.py` (`DraftChange`, `change_draft`), `backend/app/models.py` line 667, migration, tests in `backend/tests/test_active_workouts.py` through the real endpoints; then `ruff check backend`, `ruff format --check backend`, pytest for `test_active_workouts`, `test_workout_save_sessions`, `test_workout_auto_save`, `test_client_versions`, `test_train_together`. Commit, push.
4. Phone: `activeWorkoutSynchronizer.ts`, `unansweredDraftSaves.ts`, the type in `frontend/src/api.ts` (`syncActiveWorkout`), the cases above and a generated sequence test. Run `/tmp/relay-review/safe-removal/vt.sh /tmp/relay-review/safe-removal/r2.log src/activeWorkoutLostAnswer.test.ts src/unansweredDraftSaves.test.ts --testTimeout=60000`. Commit, push.
5. One run of the real synchronizer against the real API (port 8277), mobile typecheck and related jest, `docs/TECHNICAL-REFERENCE.md`.
6. `cd /home/user/wt/sign-out && git merge feature/safe-exercise-removal && git apply /tmp/relay-review/codex/round2/693.patch`, then item 2.

**PR text:** the known limit about another phone's edit merged with a lost save still stands and is worse than written there: it can lose sets without a question. Do not merge #688 or #693 before the fix.
