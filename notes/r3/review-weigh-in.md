# Review of C13 "Check-ins that notice typing slips and reached goals" (`feature/weigh-in-check`, 4c8ca20e)

**Verdict: merge after fixes** (1 and 2; both are small). 24 Dec, finished 16:05 UTC. Scripts and pictures: `/tmp/relay-review/review-weigh-in/` (own server 8413, real Chromium, made-up accounts).

## Findings
1. **must-fix: a weight below the healthy line is still announced.** Man, goal 62 kg, yesterday 62.5, logs 57: the toast says "Goal reached: 62 kg" (`m1.mjs low`, `m1-low.png`).
   A woman with goal 50 who logs 47 gets the same (rule only). `weightGoalJustReached` checks the goal's target against 60/50 kg, never the weight itself, although its own comment
   says "nor … losing weight to below a healthy one". `frontend/src/weighInCheck.ts:131-136`.
   Fix: `Math.min(goal.target_weight_kg, weighIn.weight_kg) < LOWEST_SAID_TARGET_KG[…]`. Test that fails before and passes after: `finding1-test-and-fix.patch` in my folder (18 of 18).
2. **should-fix, before merging: a double tap skips the question.** 390x844, yesterday 83.3 kg:
   - Home with the card mid-screen (Log button at y 457, behind the full-width "Yes, save it" at y 435-483): the second tap presses "Yes, save it"; 38.2 kg is saved unseen (`a1.mjs`).
   - Home with the card lower, and Body > Log weigh-in: the second tap lands on the backdrop and closes the question; the number now counts as asked, so the next tap saves it without a word
     (`s3.mjs` 7.16 after 71.6, `a2.mjs` 38.4 after 83.3).
   - Holding Enter in the Home field goes through ask, "Change it" and save by itself (`s4.mjs`). Only a keyboard that repeats.
   Cause: `asked.add(key)` runs when the question opens (`useWeighInQuestion.tsx`, `askThenSave`), and the first moments accept any tap. Not worse than today (Undo is there), but it defeats the promise.
   Fix: `dismissOnBackdrop={false}`, count as asked only on an answer, and ignore answers in the first ~400 ms and with `event.repeat`.
3. **should-fix, 200 % text only:** the title keeps "183.65 kg" in one piece, so its end slides under the × button: 28 px at 360, 68 px at 320 (`w2-2-360.png`, `w1-q-2-320.png`: the "lb" is hidden).
   Fine at 390 and wider, and up to 150 % everywhere. Letting the title break before the unit solves most of it.
4. **optional: goals are read once per opening.** Goal removed on another device while Home stays open: Home still says "Goal reached: 82 kg". A goal set there is not noticed.
   Right again after reopening the app (from the code) or visiting Body (from the code). `g1.mjs`, `useBodyScreenPrefetch.ts`.
5. **optional: history still loading counts as a first check-in.** First opening on a new device with a slow line: 38.1 after 83.3 is saved without a question (`b2.mjs cold`). `pendingHomeReads` knows this state.
6. **optional:** in pounds a goal set in kilograms reads "Goal reached: 180.78 lb"; weights elsewhere in pounds show tenths. The shared `bodyGoalTarget` does this already.

Seen, not from this change: at 200 % text and 320/360 the toast's message vanishes (only Undo and × remain); "Yes, save it" spills 24 px at 320/200 % (shared pop-up footer).

## Tested and fine
- **Slips:** kg, pounds, each typed as the other (named in the question), 8,31 with a comma, 831 refused with the range message, older date compared with its nearest day, first check-in 15-300 kg,
  very light and heavy people, a child's growth, years of pause. Real fast changes (birth, surgery, new scale) are asked once, in neutral words.
  Body sizes, growth, long pauses and fast changes were tried on the rule itself, the rest in the app. Body fat alone is never questioned.
- **After the question:** Escape and "Change it" return to the field with the number and focus; Body's form keeps everything.
- **Goals:** losing, gaining; quiet in a range. A pound goal is met at exactly its number (rule only). Changing the same day's weight away and back says it again: harmless.
  No server code changed, so nobody else is told. The question and toast words neither praise nor push.
- **Late answer on Home:** untouched fields follow the other device; typed and − / + numbers stay; weight typed, body fat still follows; what is on the screen is saved; follows again after the save.
  A refused save (422) keeps the number and offers Retry. Undo puts the field back. Midnight: 84.4 typed at 23:59 stays and is saved for the new day.
  Signed out under the open question: it closes and nothing is saved.
- **Offline:** slip asked, goal said, saved to the server once back online.
- **Layout:** question at 320-440 in steps of 10 with one-line title and buttons (48 px), no sideways scroll; dark; 780x360 sideways; 115, 130 and 150 %. Goal toast: two tidy lines at 320-340 in pounds, one line from 350; its two buttons never touch.
- **Access:** alertdialog with title and description, focus on "Change it", Tab order, polite status toast. No console errors except those I caused.
- **Rules:** `mobile/` only PARITY.md, and its line is accurate; no API change; release bullet present; no private data; the set logger is untouched, no − 2.5 / + 2.5.
  58 tests in the change's four test files pass. Merges cleanly with nine other open branches I tried.

## Not tested
Phone Back on a real phone (the script's Back leaves the page), a real screen reader, the CSV import (it never asks; it has its own review step), #693 merged together with this one (only that both merge without conflict),
switching straight to another account, real network loss between save and answer.

## Best pictures (builder's, `media/weigh-in/`; these six looked at, all good)
`body-home-slip-before-390x844`, `body-home-slip-after-390x844`, `body-home-goal-after-390x844`, `body-body-slip-after-360x780`, `body-home-pounds-after-360x780`,
`body-home-slip-after-dark-390x844`. The pop-up itself does not change with fix 2, so they stay valid. Mine for 320 px: `w1-q-1-320.png`.
