# Review of E4 `feature/ranking-assisted-lifts` at ebad63c9 (parent #728)

**Verdict: merge after fixes** (1 and 2; both small). Order, API, privacy and every other lift are right.

## Findings
1. **Should-fix before merge: one page says two things.** `frontend/src/progressChart.ts:33-35` (tile) and `:50` (Top set chart).
   a. Zero. Logged 20x8 on 1 Nov, 10x12 + 0x5 on 10 Dec. Ranking: "You, No help, 5 reps", first. Tile on the same page: "Least help 20 kg x 8, 1 Nov"; not even the
      10 kg, because the whole session is skipped (the pull request says 10 kg). Also on that page: Load/bodyweight 1.00x, session "0 kg x 5", All time PR.
   b. Equal help. 20x12 on 2 Jan, 20x8 on 3 Jan: ranking takes 12 reps, tile says "20 kg x 8" (the latest). So "as the exercise's own page has it"
      (`lift_comparison.py:7`) isn't true yet. Neither the report nor the pull request names this.
   **0 = no help is right for a member:** #720's records count it so (recordRuleCases.json "no help at all counts as the whole body"), and so do ratio, estimate and session list.
   Only the tile and the Top set chart differ. **Smallest fix:** in `personalBestProgressPoint`, only when `lowest`: accept 0 if `relative_strength != null`
   (a logged 0 has 1.0, empty help has null; checked on real answers), and at equal help take more reps. I tried it: tile says 0 x 5 and 20 x 12, the 15 closest
   tests stay green. No server change; the native tile gets it too. Without a known body weight 0 stays skipped, as today. `progressPointsForChart` needs the same
   for 0 (not tried).
2. **Should-fix: a test that doesn't test.** `backend/tests/test_lift_comparison.py:297`: "44 lb typed and 44 lb imported are the same help". With
   `-typed_weight(weight)` changed to `-weight` all 17 tests pass, because the imported set is both less and earlier. Log `client`'s set on 2026-01-01 and expect it
   before `other_client`: passes now, fails without the rule (tried).
3. **Optional, pull request text:** a Strong file with weight 0.0 on "Assisted Pull-up" also gives "No help" and first place (tried). Name it beside the typed 0 under Risks.
4. **Optional:** nothing shared (such as recordRuleCases.json) checks `lift_rank` (Python) and `liftRank` (TypeScript) against each other; each has its own tests.

## Answers
- **How a 0 gets in:** a new set row starts empty (looked at in the logger); empty is saved as null and never ranked. In the logger a 0 is typed on purpose. An import can bring one.
- **One rule?** Which lift is help, the pounds rule and "help is negative" are #720's (`body_load`, `typed_weight`, `countedWeight`). The order (least help, then reps) is new,
  once in Python, once in TypeScript; mobile imports the TypeScript. Records weigh help against body weight, the ranking can't without giving it away: right choice.
- **"50.13 kg":** two decimals is what the app shows for any logged weight (tile, sessions, the old small line); one decimal is only for estimates. Name room at 320: 73 px
  instead of 83. "Blake Tamarind" is cut at 320 on the parent too. Leave it: one decimal would hide the logged number, and #721 gives names two lines.
- **Privacy:** the order uses help and reps only, no body weight. `assisted` follows from name and equipment, and 0 kg sets show in shared workouts already (SharedWorkoutPage sends them, only the body weight is taken off).

## Tested and fine
- Own brute-force check on 703 random sets (0, empty, warm-up, drop, failed, 31+ reps, sample, future, mixed names and equipment): 1,186 places, 0 wrong.
- Parent against branch: 1,738 rankings and 52,045 bests of other lifts the same, with bodyweight lifts and added weight.
- Real server: renamed there and back, merged, name in other case, Barbell against machine (both viewers agree), failed at its target, tomorrow, negative refused (422).
- Old web + new server and new web + old server, in a browser: work, no console errors. The old head to head names the wrong leader, as before; the text says so.
- Screens 320, 344, 360, 390, 440: kg light, lb dark (not 390), long names, 200 % text (320, 360, 440): nothing new wraps or spills. 200 % overlaps on the parent too. Spoken labels are right.
- Tests: 17 server, 98 web, 24 mobile pass. 21 parts taken out: 20 red, the other is finding 2.
- Speed, sample-heavy, processor time, 3 turns: ranking 50-51 ms (parent 51-53), head to head 313-315 (316-323). Start-up script +156 bytes (the release note).
- Merged with #701, #706, #716, #736, #737, #741, #742: no conflict, tsc clean. With same-day-order alone: the same. All eight: same-day-order conflicts with the others in
  workoutFinish.ts and workoutResume.ts, nothing of this change; 43 server and 45 web tests pass there.
- Release note: true, short, in the right place. PARITY.md is right.

## Not checked
- A native build on a device (read the code: old builds show old figures in the new order). Mobile tsc not repeated. The Top set chart with a 0 drawn in it.

# Second look: 1adc3993, e81a40f5, merged with #746 (b726be48)
**Verdict: merge.** Findings 1 and 2 are gone. One small should-fix, which can also follow later.
- **Should-fix: the chart's weekly point has no test** (`ProgressScreen.tsx:516`). With `point[metric] > best[metric]` there, all tests of that screen stay green, yet a week would then show
  the most help. So the pull request's "Each rule was taken out once, and its tests fail" isn't true for this one: add a test or change the sentence. The other 16 rules, and the pounds test: red.
- **Optional:** only zeros in the chosen range (soon true for whoever needs no help) draws an axis from -1 to 1. `niceTicks` in `trainingSummary.ts:213` widens a flat line downwards too.
- **Optional:** the finish summary can now say "0 kg × 5, three sessions running" (`FinishedWorkoutPopup.tsx:127`); the tile's words are "No help × 5". A 0 couldn't get there before.
- **Optional, rare:** with machine weights evened out, 29.2 kg × 8 and 40 kg × 12 (= 29.22) in one session: tile takes 8 reps, the ranking's rule rounds first and takes 12 (`machineWeights.ts:73`).

**Answers**
1. **Other lifts:** the same as on #746. 288 exercises of 17 accounts (17,101 sessions) and 335 with random sets added, each in 5 machine views, 3 measures, 3 ranges: 3,115 of 3,115 views equal;
   guide example and 2,310 finish summaries (106 plateaus) equal. The new 0 rule doesn't look at the lift, but the server never sends 0 with a ratio elsewhere (0 of 1,412).
   `weeklyBestPoints`: no caller left out on web, in mobile/ or on another branch.
2. **Zero, empty, equal help, two sessions on a day:** tile = ranking in 26 of 26 random assisted lifts, 24 with two sessions on one day. They still differ for sets of 31+ reps, sample workouts and
   sessions with only a failed set (as every lift's tile), and for a 0 without a body weight.
4. **0 without a body weight:** the page's answer has nothing that tells it from empty (weight, volume and estimate are 0, ratio is null). It would take a new field. Leaving it is reasonable:
   records earn nothing there either, and a check-in dated on or before that day solves it.
   **Home's "Up next":** true today, but #700 and #703 don't fix it: both still call `topWorkingSet(sets)` without the kind of lift. It needs one line after them; the text says that correctly.
5. **Screens:** tile on one line at 320, 360, 390, in kg light, kg dark and lb dark. Page, chart and ranking agree. Text: true and plain, apart from the sentence above.
- 61 open branches against the new head: no conflict (`git merge-tree`). Mobile tsc 0. 108 web and 50 server tests pass. Not checked: a native build, and mobile's tests.
