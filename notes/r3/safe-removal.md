# A1: Removing an exercise never loses training

Branch `feature/safe-exercise-removal` (worktree `/home/user/wt/safe-removal`), 5 commits on `6b2d36a1`, last `c22f7dec` (the final build), pushed. `develop` is still at that base commit. Version stays 1.5.0.

## Fixes after the independent review
1. **Lost answer, then Undo** (`activeWorkoutSynchronizer.ts`, both apps). While a save has no answer, the sync reads the server before it sends or compares. If the server holds exactly what this phone sent, that becomes the new base and later changes go on top. It uses the notes `unansweredDraftSaves.ts` already keeps, so it survives a reload, in the native app too, with no change in `mobile/`.
   - It must also run when more was changed after the Undo: with one more set ticked, the server's merge would still drop the exercise.
   - **The disputed test** (`unansweredDraftSaves.test.ts:111`, 3 or 4): 4 is right when the server can be read, because the server accepts only its current revision; 3 costs a refusal and a second send. 3 is right when the phone is offline, which is what that test says it is about, but its `read` still worked. I made the phone in the test really offline and left every assertion as it was. It passes on the old code too. A new test covers the readable case (4).
   - **Thought through and tested:** another phone's edit wins or merges as before; a workout ended elsewhere stays ended; one finished here is left to the queue; discarding works; several lost answers in a row; another account on the phone; a save that never arrived; no server for four attempts (one request each).
   - **Old servers:** nothing new is asked of the server.
   - The limit that stood here (another phone's edit merged with the lost save) is fixed in round 2, below.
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

## Outside review, round 2: fixed

### State after the second review (`review-round2-688.md`), paused 24 Dec at the usage limit

**All pushed on #688, head `a96ffea8`; #693 is still at `aaa4493b` and has none of this. The tables and PR sentences further down are from before these changes.**

| Point | State |
| --- | --- |
| 1. A discarded workout came back (my regression) | Fixed, `dfd1c119`. The reviewer's 1,728 orders: 0 come back; 276 ask, the same as `c22f7dec`. If another device went on with it, the app asks, also after a restart |
| Generator hole | Closed, `862f674d`: one to three devices, start, discard, finish, next workout. It finds fault 1 at sequence 61 of the 200 in the suite |
| 2a. Stopped while a save is on its way | Fixed with a test |
| 2b. Tab with an older base | Fixed with tests (web only; the native app has one instance) |
| 2c. List missing, server knows a newer save | Fixed, `0e456196`; asks only if that save arrived. Placed after the "nothing to store" check, so a repeated discard asks nothing |
| 3. Size | In `a96ffea8`, **work in progress**: no drafts while the server has not moved on; the same draft sent again keeps its number; at most 4 earlier drafts otherwise, past that it asks |
| New, found by the generator, not from this PR | In `a96ffea8`: a phone finishes A (not sent yet), starts B, another device has C live. The phone stored C as its base; ending B then **deleted C without a question**. Same lines in `c22f7dec`. Asks now, two tests |

**Checked on `a96ffea8`:** 85 of 85 in the related sync test files; generated sequences: new server 12,000 passed, older server 12,000 passed. **Not run on it:** pytest (one line of `active_workouts.py` changed: `unanswered.base` may be left out), `tsc -b` after the last edit, eslint, the wider vitest files, mobile, the real API.

**Known gaps, not fixed (both in `c22f7dec` too, both named in the generator)**
- A phone that never got an answer to a workout's first save finishes without naming a revision. The server then ends the shared workout, so sets another device logged in it are gone without a question. Confirmed on the real endpoints (201; `/tmp/relay-review/safe-removal/test_unnamed_finish.py`). Deserves its own change.
- A phone notes the unanswered saves of one workout only. If it starts another before a discard got through, the discarded one can come back if another device had taken it up (about 1 in 10,000 sequences).
- Left out as asked: a training partner's correction after a lost answer (`PartnerWorkoutSync`, own follow-up), and the 512 kB limit (those drafts are not stored).

**Commits:** `dfd1c119` Keep a workout discarded before its first save was answered away; `862f674d` Generate workouts that are started, discarded and finished too; `a5acd054` Keep a save noted when the app is signed out before its answer; `29773d5c` Sync every open tab from the newest version one of them agreed; `0e456196` Ask when a phone forgot a save that arrived; `a96ffea8` Keep live saves small, and never end another device's workout (work in progress)

**Next commands**
1. `cd /home/user/wt/safe-removal && source .venv/bin/activate && ruff check backend && ruff format --check backend && (cd frontend && npx tsc -b && npx eslint src/activeWorkout*.ts src/sharedWorkoutTestServer.ts src/unansweredDraftSaves.ts)`
2. `(cd backend && taskset -c 2,3 python -m pytest -q tests/test_active_workout_unanswered_saves.py tests/test_active_workouts.py tests/test_workout_save_sessions.py tests/test_train_together.py)`; add one case there with `unanswered` without `base` and without drafts.
3. Save size with the reviewer's `reviewSize.test.ts` (before: 16.6 kB to 108 kB) and write the new numbers here.
4. `VITE_SEQUENCES=12000 /tmp/relay-review/safe-removal/vt.sh /tmp/relay-review/safe-removal/r5.log src/activeWorkoutSequences.test.ts --testTimeout=95000`; real API again with `/tmp/relay-review/safe-removal/r2-real/` (needs `finish` in the adapter).
5. Compare the questions on one phone with the code before (was 295 of 1,288 against 292), so none of the fixes asks more in an ordinary session.
6. `/tmp/relay-review/safe-removal/r2-big.sh`; `docs/TECHNICAL-REFERENCE.md` (drafts only when needed, limit of 4).
7. `cd /home/user/wt/sign-out && git merge feature/safe-exercise-removal`, then `/tmp/relay-review/sign-out/tests.sh`, push; `/tmp/relay-review/safe-removal/ci.sh` waits for GitHub's checks.
8. Update the tables and PR sentences below.


**Found:** `688.patch`, "keeps an undone removal or asks when a second device adds a set after the lost reply" in `frontend/src/activeWorkoutLostAnswer.test.ts`. Before: `expected [ 'curl 12,10', 'press 5' ] to include 'squat 8,8'` (1 failed, 18 passed). Now it passes.

**Cause:** the phone merges from the draft it last agreed with the server. If a save arrived without an answer, the right base is that save. The phone noticed this only while the server's copy was exactly its own save. After another device's save it used the older draft, so an undone removal looked unchanged and the server's merge took the removal.

**What changed**
- Every save carries `save: {device, number}`; `device` is new at each app start. The server keeps the last one applied per device and its revision, up to 40 devices, in a new nullable column `active_workout_sync.recent_saves` (migration 0076 on 0075).
- A phone with unanswered saves sends them as `unanswered: {base, saves}`. The server merges from the last one that arrived, or from the agreed draft. If it cannot tell, it reports a conflict and the app asks.
- When the phone cannot tell itself it sends `base: null`. A server from before this change always answers that with a conflict, so an updated native app asks there instead of losing.
- A save that comes late or twice is not applied again.
- The note of unanswered saves stays after a refused save. Before, closing the app while the question was open could lose the undone sets at the next start.
- **Older apps** send neither field and take the old path: same merge, same answers, no new field in any answer (tested). They also keep the old fault until they are updated; recorded in `mobile/PARITY.md`.
- A training partner's change with the new fields is refused; they would have chosen another merge base than the one checked.
- No source file under `mobile/` changed.

**Cases, each tested through the real endpoints or with the real synchronizer**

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

"Edited set, swapped exercise, superset, order" ran as: arrived or not, undone or kept, app reopened or not, always with another device's exercise in between (24 combinations, both ways each).

**Two tests that pinned the loss changed**
- "takes another device's edit, as without a lost answer" expected the undone removal to be dropped. Now both devices' work is kept.
- "leaves a workout ended on another device ended" expected the exercise brought back here to vanish. Now it asks; a workout with nothing missing still ends without a question.
- "merges another device's edit with a later one here" and one test in `activeWorkoutSync.test.ts` only expect the new request fields.

**Checks**

| Check | Result |
| --- | --- |
| Generated sequences (`activeWorkoutSequences.test.ts`): 2 or 3 devices, lost answers, lost saves, reopening, undo, sets, exercises, swaps, supersets, order | 0 faults in 12,000; 70 % end without a question. The suite runs 200 (`VITE_SEQUENCES=12000` for a long local run) |
| Same, server from before the change | 0 faults in 12,000; it asks in 97 % (these sequences lose far more answers than real use) |
| Same, the code before the fix (`c22f7dec`) | 725 faults in 6,000 |
| Real synchronizer against the real API (sample data; only the 240-saves-a-minute limit lifted) | 0 faults in 400 sequences, 2,839 saves |
| pytest: the new file, `test_active_workouts`, `test_workout_save_sessions`, `test_workout_auto_save`, `test_client_versions`, `test_train_together`, `test_account_backups`, related migrations | passed |
| Migration 0076 on the sample database | up, down, up |
| vitest, 24 related files | 418 of 418 (207 + 211) |
| Mobile: typecheck; jest `sync`, `workout`, `savedWorkouts`, `EditWorkoutScreen`, `finished*`, `liveMuscleSets`, `session/` | passed; 169 of 169 |
| GitHub: Frontend, Backend and Mobile checks on `9ac9cdaa` | all three passed (24 Dec) |
| `tsc -b`, eslint and prettier on changed files, ruff | passed (`mobile/PARITY.md` was already not prettier-formatted on develop) |

Not done: no browser run in this round; the question's dialog is unchanged.

**Still open**
- Two tabs of one browser share the note. An answer in one tab clears it for both, so a lost answer in the other tab at that moment could still hide an undone change. Not tested.
- If the browser's storage is full, the note cannot be kept.
- After such a case the workout's revision can go up once more, so finishing at that moment on the other device can ask for a review.
- `reimport-knows-exercises` also has a migration 0076 and must be renumbered.

**GitHub's first run failed on the generated test's time only** (`a23ffbd4`: 463 other files passed). It ran 1,500 sequences, 5.5 s here, over the 5 s limit per test. No sequence hangs: about 4 ms each, 43 ms the slowest, no timers or waits, at most 28 logged steps. The suite now runs 200 sequences (0.7 s and 0.3 s here), and the code from before the fix still fails at the third. The long run was repeated with the final test: 12,000 per kind of server, 0 faults, 39 s and 19 s.

**Commits:** `3c06f086` (reviewer's test), `3021b843` (server), `7f811f9b` (app), `a23ffbd4` (docs, release bullet, parity), `9ac9cdaa` (fewer sequences in the suite).

**Sentences for the PR text of #688**
- Replace the bullet about 11,400 random runs with: "**Generated sequences** on two or three phones with lost answers, lost saves, reopening and Undo: 12,000 without a silent loss; the code before this fix lost or brought back something in 725 of 6,000. 400 more ran against the real server. The test is part of the change."
- Add to "A lost answer on a weak connection": "This also holds when another phone saved in between: the server now remembers which saves arrived, and if it can't tell, Relay asks which version to keep."
- Add to risks: "Adds a nullable database column (migration 0076, reversible). Apps not yet updated sync exactly as before, including the old fault. Two tabs of the same browser are not covered."
- `Platforms: both` for this part: the native app gets it through the shared code with its next build. _Suggestion, not tested on Android/iOS._
- After the review (`review-round2-688.md`): fix 1, the discarded workout, pushed as dfd1c119. Next: generator with start/discard/finish/second workout, then fixes 2 and 3, then merge into #693.
