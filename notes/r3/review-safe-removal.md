# Review of A1: removing an exercise never loses training

Branch `feature/safe-exercise-removal` at `946e0979`, base `6b2d36a1`. Independent review, 24 December. The machine was at load 25 to 100, so I give no timings as speed results.

## Verdict: merge after fixes

The superset repair is right and I could not break it. Undo is right as a rule, but in two situations logged sets still disappear: one is easy to meet on a weak signal, the other is rare and new in this branch.

## Must fix

**1. On a weak signal, Undo brings the exercise back and the sync then removes it again, logged sets included.**
- **What happens:** the removal reaches the server but its answer is lost. The phone still compares with the version before the removal. Undo makes the workout equal to that version again, so the phone, or the server's merge, reads "nothing changed here" and takes the version without the exercise. No message appears.
- **Reproduced** in the running app, 2 of 2 runs where the removal's answer was lost and Undo was pressed: Back Squat with 2 logged sets came back, and was gone at the check 12 s later (in one run already in the picture taken straight after). `lost.mjs 8277 remove`, `lost-remove.log`, `lost-sheet.png`. Also in a server test, `test_undo_after_a_lost_answer`.
- **Cause:** `frontend/src/activeWorkoutSynchronizer.ts:179-200` compares with, and sends, the old base after a save that got no answer. The fault is older than this branch: on the base, Undo after a swap turned back into Bodyweight Squat the same way (2 of 2). Here it breaks the promise of the change.
- **Fix that worked in a simulation** for remove, swap and deleting a set: remember the unanswered save. If the workout has changed since, read the server first, and if it holds exactly that save, use it as the new base. About 12 lines, sketch in `fix/src/activeWorkoutSynchronizer.ts`. 33 of 34 sync tests pass with it. The other, `unansweredDraftSaves.test.ts:111`, expects the older revision number on a finish; the sketch already sends the newer one. My sketch forgets after a reload; the saved notes in `unansweredDraftSaves.ts` could cover that. It needs a test, and both apps get it.

**2. A set another phone logged can be dropped by a removal tapped in the same moment.**
- `WorkoutLoggerScreen.tsx:1558-1569` (`removeExercise`) and `:515-522` (`swapTypeExercises`) store a list worked out from the last drawn screen. The base worked from the current list.
- **Reproduced** by delivering the other phone's change and the tap together (`race.mjs`): the base keeps the other phone's set, this branch loses it on screen and in storage. The moment is short, so this is rare.
- **Fix:** `setMovements((current) => removeMovement(current, movement.key))`, and the same for the type change. Undo already copes with a list that moved on.

## Should fix

**3. Undo does nothing if the exercise was added again within the 5 seconds.** The toast closes, and the removed sets are gone (`movementChanges.ts`, `isElsewhere`). Found by 100,000 random sequences, and the only way they found to lose anything. If nothing is logged on the new row, put the old one back in its place.

**4. A new test depends on machine speed.** "keeps sets ticked on other exercises when the swap is undone" uses the real 2.5 s toast and failed here because the toast had closed. Hold the toast or use fake timers.

## Optional
- **A tap in the last moments of any toast is lost** (`Toast.tsx`, not new). The countdown stops under the finger and goes on when it lifts, so with 50 ms left and the click 100 ms later, Undo never runs. Proved with a timed test. Better as its own change.
- After Keep or Escape, keyboard focus falls to the page instead of the exercise's menu button. `PopupDialog` has `returnFocus` for this.
- With very long names the toast loses the word "removed", and at 200% text the question's title is cut to "Re m…". "Removed <name>" would keep the meaning.

## The two early misses
Not proven. Three causes fit; I saw 1 and 2 in the app and 3 in a timed test:
1. The lost answer above: Undo is reversed almost at once.
2. The check came too soon: here the screen took 1.5 to 1.7 s to change after the tap, and the script looked after 1.5 s.
3. The late tap. The builder's script clicked from inside the page, so this one fits least.

## Checked and found fine
- **Undo rule:** 100,000 random sequences of ticks, added, deleted and moved sets, weights, notes, new exercises, regrouping, reordering and removals from another phone. Nothing lost or doubled apart from 3.
- **In the app:** the middle and the first of a group of three, two removals in a row (Undo returns the last), removing everything, Back (Undo is gone, as planned), and a running rest: same row, same end time.
- **Server:** 73 group shapes, among them groups of three and two mixed groups, each saved, edited and sent again, plus requests labelled as older versions. Order, notes and groups of two or more never changed. A repeat with different groups is still refused. Create, edit and automatic save share this check. Imports never send supersets (read). Friends read what is stored, which is no group (read).
- **The question:** appears only with a ticked set; Enter, Tab, Escape, Back, a tap outside and a double tap all behave; Undo is the next Tab stop. Title and message are linked for screen readers.
- **Sizes:** 16 widths from 320 to 1440, light, dark and 200% text, longest names: no sideways scroll, nothing off screen, buttons at least 44 px high.
- **`expiredSuggestions`:** legitimate. I put the old helper back and exactly the builder's five tests failed, each only because `supersetKey` was null instead of `sample-superset`. The helper kept one of a pair by accident, and the new behaviour has its own test. The same file already clears that key elsewhere (`:516`).
- **Tests:** the five new server tests fail on the base. The removal tests in the app pass with a longer time limit.
- **Rules:** version, release note, parity line, shared modules and toast use are right. No private data.

**Not checked by me:** editing a saved workout, the finish offline, Train together on two phones, and the native app.

## Pictures for the pull request
From `/tmp/relay-review/media/safe-removal/`:
1. to 3. `logger-removed-after-360x780`, `-390x844`, `-440x956` (main). Take them again: the ring around × comes from the script holding the toast.
4. `logger-removed-before-390x844`: a superset of one.
5. `logger-remove-question-after-390x844`
6. `logger-undone-after-390x844`

Scripts and logs: `/tmp/relay-review/review-safe-removal/`.

---

# Second look at `c22f7dec` (24 December)

## Verdict: merge

All six points are fixed. I found nothing that loses more than `develop`. The small points below can wait.

## 1. The sync
I ran the real sync code of both versions against a copy of the server's merge, with random edits, Undo, reloads, and saves whose answer was lost, that never arrived or that arrived late (`v2/syncfuzz.ts`).

| Random runs | Silent loss, develop | Silent loss, branch | Lost only on the branch |
| --- | --- | --- | --- |
| One phone, no late saves, 1,200 | 36 | 0 | 0 |
| One phone, some saves arrive late, 1,200 | 32 | 2 | 1, where develop asked instead; see "Late saves" |
| Two phones, reading and sending fail together, 4,000 | 11 | 3 | 0 |
| Two phones, they fail separately, 2,500 | 8 | 4 | 0 |
| Finish and discard, 2,500 | 5 | 2 | 0 |

- **Doubled sets or workouts:** none. Half of the two-phone and finish runs had develop's sync code on the second phone; its older screens were not run.
- **Normal case:** no extra read. In 1,800 runs on a good network, reads and saves were equal in number to develop's.
- **Late saves:** the trace I read is a save the server handles only after a newer one was answered. Develop has the same kind of fault.
- **More questions in a few runs:** 4 of 4,000 and 6 of 2,500 ask "which version" where develop did not. In those I read, both phones had changed the same exercise.
- **If reading fails but sending would work,** the change waits for the next try, on the phone. Finish can wait for a read and a save, 10 s each, instead of one.
- **Real app, final build:** `lost.mjs remove`, 1 run: the exercise, both sets and the superset stay (`v2/lost-final.log`). `race.mjs`: the other phone's set `*77` is kept.
- My first simulation also showed cases worse than develop. Those I read came from the script (ticking a set twice, events only one version could meet). With that corrected there were none.

## 2. The edited test
Honest. With its assertions unchanged it passes on develop's code too, and the phone is now offline as its description says. The behaviour did change when the server can be read (4 instead of 3); the new test states that openly and fails on develop.

## 3. Undo after adding the exercise again
60,000 random sequences, 7,804 with a takeover: no logged set lost, changed or doubled. Old logged sets come first, then the new row's. No mixing of strength and cardio, no superset of one. The new row keeps its own place and superset.
- **Optional:** the old row's note is dropped when the new row has a note, or when the old row had no logged set. A note typed on a new row with nothing logged goes with that row.

## 4. Toast
Nothing hangs or piles up. My six tests pass: ten late presses, a cancelled press, busy, a new id after a pause, an early press (no extra time), five toasts in a row. The Undo hooks have no timer of their own.

## Known limits
All acceptable:
- **Another phone's edit merged with the lost save:** as on develop, and it needs two phones in one workout, a lost answer and an Undo together.
- **The others** (edits to old workouts offline, very long names with large text, the native app's Undo) are older or cosmetic. The native gap is in `mobile/PARITY.md`.

**One limit to add to the list:** signing out after that Undo but before the next successful sync clears the workout from the phone without a warning, because `hasUnsyncedWorkout` (`sessionCleanup.ts:78`) finds it equal to the last confirmed copy. The server may hold the version without the exercise. That file is the same on develop. A good small follow-up: also count saves without an answer. Shown with a unit test, not in the app. An expired session keeps the workout (read, not run).

## Tests
Seven changed or related files: 102 passed. `AppExerciseSwap`: 20 of 21; "asks every time…" reached its own 30 s limit, which develop has too, and passed alone with 300 s. Load was 40 to 60.

**Not checked:** mobile typecheck and tests, the CSS for large text, an older app version on a real second phone.
