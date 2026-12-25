# Review D21 (rv-question) - in progress
Shared rule, own cases (vitest, scratch):
- Same exercise twice: pairs blocks in order only -> set that IS in the finished workout listed as only here; "count twice" missing (activeWorkoutSyncDiff.ts ~105).
- Sets reordered inside one exercise -> row "Order and supersets: Squat, Curl / Squat, Curl", both sides identical.
- Cardio under a minute / same rounded minute: "0 min / 0 min", identical text for a real difference (syncSetText rounds).
- Set numbers count warm-ups and drop sets; logger numbers only working sets (setNumberLabels, WorkoutLoggerScreen 3028).
- Shared text for native: "Other device: –" for sets the finished workout may well have (line ~232).
- Resumed (re-opened) workout: to check in app.
- OK: changed both, unticked, drop, partial/assisted, bodyweight, lb, superset, notes, warm-up.
In the app (port 8381, account ann; pictures /tmp/relay-review/rv-question/):
- Finished elsewhere: both answers do what they say, server read afterwards. Set labels wrong: logger shows W/1/2/D, question says "Set 3", "Set 4" for logger's 2 and D.
- MUST: re-opened (resumed) workout finished on the other device: the question compares with nothing (saved looked up by client_session_id only, ActiveWorkoutSyncDialog.tsx 39-41). Says all sets here "are removed" though 3 of 4 are in the saved workout, hides the set only the finished one has, and "goes on here as a workout of its own" is false: the draft keeps resumingWorkoutId. Picture resumed.png.
- Request hanging: question after 5.5 s; Finish meanwhile says "Resolve the workout sync conflict before finishing." with nothing on screen to resolve (PR text admits it). The finished workout was known already, waited anyway.
- Resumed, continued: after "Keep this device", Finish gives "This workout was changed on another device after you opened it here. Discard / Keep my version" (picture sheet4.png); "Keep my version" rebases and replaces the saved workout (finishedWorkoutSend.ts rebasedFinishedWorkout), so the other device's 22 kg x 10 goes, never named in the question.
- Ended here (discarded), other device has more: "Use other device" opens it with the other's sets, server the same. OK.
- Layout 320x568 / 390x844 light, dark: fine. 200 %: nothing sideways, close button covers title (known).
Verdict: merge after small fixes. Not tested: native app, "Keep this device" in the state ended here, merged/deleted exercises in the app, real second browser, pressing "Keep my version".


# Second look (d802ceb9)
Rule re-run with my cases: numbers, reordered sets, cardio seconds, same exercise twice, native "Ended" fixed. Rare leftover: two blocks of the same exercise swapped -> question with an empty list (nothing lost).
In the app: resumed case fixed (question names 85x5 here, 22x10 only in the saved one; Keep my version -> r3 without 22x10). Finish while waiting: question after 2.6 s. Plain start, discard, finish with one device unchanged, question never seen. First resumed run asked after 6 s, checking.
- 6 s wait explained: machine load 43 (others compiling); a traced repeat asked after 1.1 s.
- Finish while waiting: nothing on screen changes for about 2.6 s (r2-wait1.png), then message and question together (r2-wait2.png).
- Left: resumed workout, list of workouts not read within the limit: compared with the old saved copy (read in code): "Finishing replaces the saved workout." without "deletes ...", and the other device's set isn't listed. Fix: when saved.revision <= resumingWorkoutRevision say "and deletes what was added there".
- PR text: "the order" is only listed when nothing else differs.
Verdict: merge after small fixes (that one sentence).
