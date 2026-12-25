# Review of C4 finish-popup at 621b064b (25 Dec, 06:10 UTC)

**Verdict: merge after small fixes.** One must-fix (one line). Phone and server agree on every record I compared; the fault is in App.tsx, in which pop-up the server's answer goes to.
Scripts, pictures, logs: /tmp/relay-review/review-finish-popup/ (tests/ has the comparison and the checks). My worktrees and servers are gone; the builder's worktree is untouched.

## Must-fix
1. **Resume from the pop-up, finish again: the record is said twice, and the second pop-up never gets the server's answer.** `completeWorkoutSave` (App.tsx) looks in `closedFinishes` before the open pop-up. The one closed by "Resume workout" is the same workout, so it wins. A regression: before C4 the open pop-up was the only one asked.
   - Steps (390 px, sample-regular): finish with Barbell Row 62.5 x 12; Resume workout; add Bench 75 x 11 (best 67.5); Finish. The pop-up says "75 kg x 11 · beat 67.5 kg x 11" and a message over it "All time Relative strength PR · 1.23x BW · at 83.3 kg BW". The stored summary has no `records`, so a wrong line stays wrong and the share card is given 0 records. resume3.mjs, shots/resume-twice.png.
   - Fix I tried: `[finishSummaryRef.current, ...closedFinishes.current]`. Built and repeated: no message, records stored; AppFinishSummary tests pass. Not tried: with two closed pop-ups of one workout the oldest still wins, so better: correct the open one, and leave out records that any pop-up of this workout named. No test covers this path; add one.

## Should-fix
2. **Closed without signal, app reopened, back online: the same records are announced again.** `closedFinishes` is a ref and is lost on reload; the queue is not. Offline at the gym and online at home is the usual case. offline.mjs reload. With a second finished workout waiting, the message comes over that one's pop-up (two.mjs). Keep the closed pop-ups' lifts on the device, or correct the PR sentence.
3. **"Heaviest yet" can be untrue.** `heaviestYet` compares with record-eligible sets only. After 110 kg x 2 marked failed (target 5), or 110 x 2 as a drop set, 107.5 x 1 says "heaviest yet" (tests/zzChecks). The server's `best_weight_kg` leaves those sets out too, so for older days only the server could know.
4. **TECHNICAL-REFERENCE.md contradicts itself.** The older paragraph on the pop-up still says records are added to it and that both suggestions are checked with the server first; the new one says nothing is fetched and "up to 1.5.0 ... waited for the server". 1.5.0 is the pending release that ships this: "before 1.5.0". Same slip in test_finish_lines.py:113 ("1.5.0 and earlier").
5. **Rules without a test** (rule removed, chosen tests still pass): the app asks for `normalised=true` (api.ts); no "heaviest" on a normalised exercise; a block or fresh start from before the known days is skipped; a workout dated before the known days.

## Optional
6. A "best since 1 Oct" line closed before the sync: the server has an all-time record, nobody says so (`untold` skips every lift that had a line). Needs older bests not loaded. cases.mjs since close.
7. Cardio with unknown history: the second run of the day beats the first and says "farthest since 1 Jan"; strength skips that case.
8. "Plus 12 warm-ups and 2 cardio ·" ends with the dot when it wraps (builder knows).
9. From reading only: a training partner whose date is far behind yours (other time zone) would show a date instead of "Live".

## Sentences in the PR text that are not true
- "If you close the pop-up before the workout has synced, the same records are not announced a second time." Only until the app is reopened (2).
- "The server's answer only corrects a line where it stands": not after Resume (1).
- "A lighter day ... gets no line": 55 kg x 12 at 80 kg after 57.5 x 12 at 85.7 kg gets a trophy and "best for your body weight". Same rule as the server's, but say so.
- "API: two additions": three. Every best in the baselines also gains `machine_factor`, with or without the parameter; so "the same answers as before" is "the same values, plus one field".
- Not checked by me: 393 tests, "up to three" requests, the old heights, "Share was cut off".

## What I tested and found fine
- **Phone against server:** 138 made-up accounts, real API answers into `finishLifts`: barbell, bodyweight, assisted, normalised machines, cardio; pounds; warm-up, drop, failed, unticked sets; weigh-ins; blocks, fresh starts; missed days; resumed; older days condensed. 1,125 lifts, 301 with a record: same lift and scope every time. With the machine factor switched off the comparison finds differences, so it can fail.
- In the app, lines against the server's records: two workouts waiting offline ("beat 75 kg x 11"), missed day with a heavier later day, first workout (320 px), 13 days (no greeting) and 14 days ("Welcome back").
- Old and new: C4's app on a server without C4, and the 6b2d36a1 app on C4's server: right records, no failed request.
- Layout: 320 to 440 px in steps of 10, kg and pounds, four summaries x five server answers: one height each, nothing broken or over the edge. 200 % dark at five widths: one height. 1440 px fine.
- Keyboard order, Escape, screen-reader tree, reduced motion: fine.
- Safety: no streak, no push to train again, no suggested weight. "Heaviest yet" is information without a trophy.
- Tests: 28 changes to the code tried, one of them the fix; 22 of the 27 others make a test fail. The survivors are the four in 5 and one that changes nothing visible.
- Merges: #737, #738, #739, #740 one after another onto 621b064b: no conflict, typecheck passes, 290 tests pass.
- AGENTS.md: rule in a shared module, PARITY.md, note in both files, no private address, no mobile source.

## Not tried
Real phones; Safari or Firefox; Train together with two people; merging exercises with normalised machines; Compare machines and Set rep range clicked through; bytes loaded before Home; full test suites.
