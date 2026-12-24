# Review of C13 "Check-ins that notice typing slips and reached goals" (`feature/weigh-in-check`, 4c8ca20e)

**First look, 4c8ca20e: merge after fixes** (1 and 2; both are small). The current verdict is in "Second look" at the end. 24 Dec, finished 16:05 UTC. Scripts and pictures: `/tmp/relay-review/review-weigh-in/` (own server 8413, real Chromium, made-up accounts).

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


# Second look (2d2b41b0), 24 Dec, 17:33 UTC

**Verdict: merge after fixes.** Findings 1, 2 and 3 of the first look are solved. One small thing is left:
the speed rule still announces a fast loss over a few weeks, and the comment beside it says it doesn't (A). A one-number fix, or accept it and correct the comment.
Everything else is ready; no third look is needed for that.

**A. should-fix: fast loss over a short time is still announced.** In the app: 85 kg to 80 kg in three weeks (2 % a week), goal 80: "Goal reached: 80 kg" (`z2-fast.png`).
`weighInCheck.ts`, the comment above `WATER_RATIO`, says "Losing 1.5% a week mostly stays unsaid, 2% always". That holds only from about 6 and 4 weeks on; the report's table says "more than 1% a week plus 3%", which is right.
Rule run 300 times per case, with day-to-day swings of 0.7 % (`probe3.txt`), share announced:

| Water allowance | 0.5 %/wk, any length | 1 %/wk, any length | 1.5 %/wk: 2, 3, 4, 6 wk | 2 %/wk: 1, 2, 3, 4 wk |
| --- | --- | --- | --- | --- |
| 3 % (now) | 99-100 % | 97-99 % | 95, 84, 66, 18 % | 97, 71, 24, 0 % |
| **2.5 % (suggested)** | 97-99 % | 90-98 % | 85, 63, 36, 3 % | 92, 41, 2, 0 % |
| 2 % | 88-93 % | 66-92 % | 60, 35, 11, 0 % | 77, 15, 0, 0 % |

Within one or two weeks no number can tell speed from water. Not a danger by itself: the 60/50 kg floor and the 3 % limit hold, and the words are neutral.

**B. optional:** one much too high number left in the history (183.6 saved a month ago) silences an ordinary goal for good, as do swings above about 1.2 % a day (said in about 4 of 10). The safe mistake.

**C. not from this change, for the lead:** Home paints every loss green ("−64.7 kg in 30 days", `trend-down` in `bodyCheckInSettings.css`), whatever the goal or the weight. That says "good" about losing more than any sentence here.

## Checked
- **Goals in the app:** man 57 at goal 62, woman 47 at goal 50, 4 % past the goal: only "Body weight saved". Ordinary loss and ordinary gain: "Goal reached: 82 kg" / "58 kg". Rule only: exactly 60 (man) and 50 (woman) said, 59.9 with no sex set not said.
- **Words, read as somebody who struggles with weight:** "Goal reached: 82 kg" states a fact, with no praise, exclamation mark, speed or next target. When it stays quiet the ordinary saved message appears, so nobody is told off either. "Is 38.1 kg right?" is about the number; the line below names the earlier check-in.
- **Real taps, 360x780 and 390x844:** 24 double or triple taps on Home, 0 to 330 ms apart, with the button under "Yes, save it", under "Change it" and lower, and 6 double taps on Body: the question stays, nothing is saved. Enter held 1.2 s: stays. A new Enter held 1 s: "Change it" once, not saved. One ordinary tap on either button works. (`z1.mjs`; its two FAIL lines are my script's: it looked for "39.0", the app writes "39".)
- **Shared popup header:** What's new, Log weigh-in, Goal and Measurements at 360x780 are the same to 0.1 px as on the base at normal text size (× 44x44). At 200 % the × is 48 instead of 88 and the title has 40 px more room. Not measured: every other popup; the rule can only act above 109 % text.
- **Title:** 320-440 in steps of 10 on one line at normal size; 115 to 200 % never under the × (at least 22 px apart, 200 % at 320).
- **Diff since 4c8ca20e:** seven files, all for these findings; no test weakened (the dropped title check is the wanted break before "kg"); nothing in `mobile/`. 72 tests in five files pass.

Not tested: a real phone, its Back button, a screen reader.

Still open from the first look, shared by all pop-ups and not from this change: at 320 px and 200 % text "Yes, save it" runs out of its button (`z3-200-320.png`).
