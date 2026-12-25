# Review of D12 Closest swaps first (rv-swaps, in progress)
- Own comparison through the real server credits: 93 lifts today, 153 with #676. Same lifts and percentages in every list, 78 and 144 reordered, cardio unchanged (7 and 15 cardio). All rows of the PR table reproduce.
- FOUND: with #676, Deadlift goes from 3rd to 8th for a Romanian Deadlift, BEHIND Power Clean, Snatch and Clean and Jerk (extra credit 1 / 1.5 / 2 against Deadlift 2). Same for Kettlebell Swing and leg curl (13th). PR text does not say so; the unit test's Deadlift (extra 0.5) hides it.
- Habit: somebody who always makes the same swap (top-match pairs): 155 of 592 no longer first today, 104 below 3rd; mostly rows for pulldowns and Dips. Machines/dumbbells with equal muscles still come first.
- Speed 500 exercises: 0.55 -> 0.88 ms median.
- With a usual push/pull/legs history and #676, a lifter who deadlifts saw Deadlift 1st for a Romanian Deadlift; now it is 8th, behind Snatch and Clean and Jerk they never did. Elsewhere the new order is as good or better with history too (Cable Fly -> Dumbbell Fly, Pushdown -> triceps extensions, Pulldown -> chin-up). "Recent use before simplest" fixes the Deadlift but brings Dips back for bench, fly and pushdown, and Barbell Row for a pulldown: not better.
- Cause is #676's data: Power Clean, Snatch and Clean and Jerk have no Forearms and Mid / Upper Back credit, though Deadlift has both. With both added (tried): Deadlift 5th, Power Clean 6th, Clean and Jerk 10th. Cost: for Deadlift, the three move just above Rack Pull.
- Unit test's "Deadlift" (extra 0.5) stands before a power clean; the real one (extra 2) stands after it.
- Edge cases read: cardio (no credits: main false, extra 0, so recent then name), no muscles (match 0, filtered out), -Infinity harmless, credits only 0.5 or 1 so no rounding trouble, excluded and hidden as before, old NaN (Infinity - Infinity) gone.

## Verdict: merge after small fixes (text and one test name; no code fix needed)
Should-fix
1. PR text, after "One you may see differently" (line 45 or so): say that with #676 Deadlift falls from 3rd to 8th for a Romanian Deadlift, behind Power Clean, Snatch and Clean and Jerk. r3/closest-swaps.md "I found none that got worse" is not right.
2. exerciseSwap.test.ts: rename the fixture "Deadlift" to "Stiff-leg deadlift". The real Deadlift has 2 extra credits and stands after a power clean.
3. PR text: "both counted as 100% and the alphabet decided": recent use decided first, then the alphabet.
4. PR text: the table is for somebody who used none of these lifts recently. Say so.
5. PR text, Risks: give the size. Always Barbell Row for a Lat Pulldown: 1st -> 10th today, 12th with #676.
6. PR text: drop "Left out: Up next ...", it has nothing to do with this change.
Optional, for #676 (not this branch): add "Forearms" and "Mid / Upper Back" to the assisting muscles of Power Clean, Snatch and Clean and Jerk in backend/app/training_metrics.py. Changes weekly muscle sets for these lifts, so it is a decision.

## Tests
- New tests: both fail with develop's rule, all 20 pass with the new one.
- AppExerciseSwap: 11 of 12 pass with a longer limit; "asks every time, from every type to every other" has its own 30 s limit and ran past it (load 60). It does not use this rule.
- Mobile swapMachine: 29 of 30; the failing one is the missing toastShowing mock. The branch changes no mobile file.
- Not tested: a running app or phone, typecheck, lint, build.
