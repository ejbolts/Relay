# Answer to both challenges (experience)

Read only: nothing was built or run for this. Paths are under `frontend/src/` and `backend/app/`. What I don't mention, I accept. That includes dropping my 10% rule, my own cardio queue, my separate line for the weight steps in every open set, and my "not today" time rule.

**1. Back-off rule without a percentage: agreed, one side effect to state.** `suggested` is safe: draft sync accepts unknown set fields (`active_workouts.py`, `DraftSet`), and `finishedWorkoutInput` sends a fixed list, so it never reaches the saved workout.
- The gap grows. After 80/80/77.5 with the range reached, the next start is 82.5/82.5/77.5, then 85/85/77.5: only rows at the top weight get the target (`withTargetWeight` in the branch), and ticking no longer passes weight on to a row that was suggested something else. Raising the last set by hand once heals it. Acceptable, but say it in the PR and `TECHNICAL-REFERENCE.md`, and add a test with a second session.

**2. Steps instead of the rest select: agreed, with a sharper condition.**
- Decide per set with `restRowShown(item, …)` (`workoutRestHistory.ts:53`), not by the "Show rest times" setting. A set without a rest has no rest row, so its select must stay. Default rest is None for everyone, so this is common.
- "Hide the steps when the weight is empty" makes a line appear while you type the first digit. Decide when the set opens and keep it until it closes.
- Challenge 1's rounding to 0.5 contradicts its own example (81.25 + 2.5 = 83.75 is not a multiple of 0.5) and breaks 1.25 kg plates. Use the exact step the "try 82.5 kg" line uses (`nextWeightKg`, `repProgression.ts:51`).

**3. Back: `below` as a tab name is not enough once pages have entries. This is the point I would not build as written.**
- Home → Training → exercise → tap Home: the entry below is Training, so the helper replaces. History is then Home, Training, Home, and Back returns to Training. The same happens after finishing or minimising a workout started from Training. Challenge 1's Profile case only moves from "lands on Profile" to "Back goes to Profile".
- Fix: keep `homeIndex` (index of the nearest Home entry beneath) in the state, set on push, kept on replace, and step with `history.go(homeIndex - index)`. For the arrows, the entry below must match in tab **and** `view`: exercise A → exercise B are both `progress`.
- Second fast tap: the two corrections differ. Take challenge 2's (replace now, push on landing). Holding the history write risks the test at `AppBackNavigation.test.tsx:171`, which reads the address inside the same click. Extend it to **every** screen, not only tabs: a workout opened in that moment must not be put back to Home.
- Neither covers a third tap. Home, Training, Home within the wait starts a second step back and leaves the app. Rule: never start a step while one is under way. Needs its own test.
- Store the **expected index**, not a yes/no mark. If the step never lands, a yes/no mark would let the next real Back skip the unsaved-edit question.

**4. Cardio through the finished-workout queue: agreed, it is better than mine. Two dangers in the extra field.**
- *Refused, then reviewed:* the session reopens in the logger, and `finishedWorkoutInput` (`workoutFinish.ts`) rebuilds the exercise from a fixed list. Watts, METs and climb are gone without a word. Carry the field in the draft exercise and send it again.
- *The fault challenge 1 found in change 1 comes back:* a reviewed session is a live draft with a revision, so a repeated send is compared by `already_saved` (`active_workouts.py:465`). The stored copy is rebuilt without the new field, so a lost answer ends in 409. Leave the field out of `comparable`, and test the same POST twice **with** `active_workout_revision`.
- Use it only when no session exists yet. An edit that omits it or sends `null` must keep the saved values, as `sync_workout_cardio_sessions` does today.

**5. "Never after the first touch": right problem, too strict.**
- A scroll is a touch. Challenge 2 saw Home ready after 5 to 6 s on a busy machine; anyone who scrolls before then would never see the review. It is one of the few reasons to come back.
- The app has no "visit": `launchPrompt` (`App.tsx:429`) is never reset. An installed app kept open since last week would never show it again; today a new week can still open it.
- Rule instead: a tap on a **control** since Home appeared blocks it; a scroll or finger down only delays it until 1 s of quiet. Start again when the app returns to view on a new day. The bell keeps it either way.

**6. Missed days from the server: agreed. The empty duration must not be stored as `null` in the queue.**
- Any release before this one treats that entry as damaged (`isPendingSave` wants a whole number ≥ 1). `readStored` filters it out, and the next add or remove writes the filtered list back: **the workout is deleted**. An older open tab or a rollback is enough. `AGENTS.md` forbids discarding stored drafts.
- Fix: store the minutes as today, plus an optional `pendingSave.durationUnknown`. The send loop and the waiting preview turn it into "no duration". An older release then saves "1 min", as now, and loses nothing.
- In a workout-following split, one due workout can be marked on several days (`test_training_split.py`: Lower on the 28th and the 29th). "Was planned for" would be untrue there; write "Lower was up next on Wed 28 Oct".

**7. Dropping 16, the glide and the sixth row: agreed.** Keep one line of 12 that is no animation: closing a long session whose top has scrolled away brings its summary back into view. It goes with the comments fix.

**8. The weigh-in question (17): challenge 2 drops it by mistake, as far as I can see.** `c-proposal.md` 14 does not contain it; it says "Theirs first". Keep 17, or name who builds it.
