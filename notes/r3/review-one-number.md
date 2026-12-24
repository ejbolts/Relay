# Review of C8 "One number, one meaning" (`feature/one-number-one-meaning`, a80a8ebd, on C7 2c692b5f)

**Verdict: merge after fixes.** The set counts are right. But the page title breaks with larger text, and with cardio logged as the app logs it, Training contradicts itself. The sample accounts hide that: all their cardio is standalone.

Test account `one-mix`: three lifting workouts, one ending in a run, and two cardio-only sessions. Pictures: `/tmp/relay-review/review-one-number/shots/`.

## Must fix
1. **"Training" breaks apart with larger text.** The new grid (`pulse.css:389-416`) squeezes the title beside the three buttons. Seven widths measured, 320 to 440:
   - 115 %: two lines at 320. 130 %: "Trai/ning" up to 375. 150 %: 2 to 5 lines.
   - 200 %: 4 to 8 lines at every width, one letter per line up to 390 (`s2.jpg`).
   - C7: always one line. `narrow.mjs` measured the small line, not the title.
   - Fix: let the buttons drop to their own row, as on C7.
2. **"Cardio" has two meanings on one screen.** The heading says "3 workouts · 3 cardio logged"; the week rows below add up to 2 cardio.
   - This week: Home "2 workouts · **2** cardio", Training's row "2 workouts · **1** cardio", the strip "2 sessions".
   - The heading counts every session, `groupWorkoutsByWeek` (`trainingSummary.ts:504`) only cardio-only workouts.
   - Fix: use `cardioSessionCount` in the week rows (shared with the native app).
3. **The block summary now disagrees with Training.** For the same days: "Workouts 5" against "3 workouts". On C7 both said 5.
   - The server's `workout_count` includes cardio-only workouts (`tracker.py:2806`, `training_blocks.py:115`).
   - Fix: add an optional strength count, as `strength_workouts` did.

## Should fix
4. **"Zone 2 0 / 150 min" under "75 min · 2 sessions"** without heart-rate zones. C7 showed "–".
   - The form always sends no zone (`cardioForm.ts:160`) and the server gives cardio from a workout none (`effective_zone`), so it stays 0. The comment at `CardioScreen.tsx:590` is out of date.
   - Home and the review already say 0. Better: "–" with "Set zones" in all three, unless the number is above 0.
5. **A run finished offline is missing from the heading** until sent, although its row is listed. C7 went from 61 to 62; now it stays "43 workouts · 18 cardio". `dashboardWithPreview` (`pendingWorkoutPreview.ts:397`) never raises `total_cardio_sessions`. (Probe test.)
6. **Pairs that still differ and are not named as gaps:**
   - A friend's profile: "Workouts **3** · Last 30 days **5**" (`sharedProfileDisplay.ts:232-236`).
   - Train together: the partner's count includes warm-ups and cardio (`trainTogether.ts:241`, `TrainTogetherPartnerView.tsx:488`). From the code, not run.
   - Fix them or soften the release note ("now match between Home, Training, Social and the logger").
7. **One block, two ends** (named as a gap). Home: "Finished · ended 22 Dec". Summary: "Block complete · 19 Dec – Today". Suggest "planned to 22 Dec" on Home.

## Optional
- "1652 workouts" on Training; Home's formatter writes "1,652".
- "0 of 2 cardio sets ticked", and the "No working sets" popup's "8 sets aren't ticked", count cardio as sets.
- After ticked warm-ups the header says "0 sets"; "2 warm-ups" would be clearer.
- The tour text also changes in the native app; `PARITY.md` does not say so.

## Tested and fine
- **Awards do not move.** New, Regular, Heavy and Edge on both servers: borders, badges, collection, history, cardio, training time, streak and blocks are identical; records differ only in their random ids.
- Logger: warm-ups, working sets, finish question. Missed attempts count nowhere; partial and assisted reps are not added.
- One workout shows 4 sets on its card, in the feed, on the friend's page and on the calendar day; the run there reads "Cardio".
- Block dates. "This block", "Not in this block", "In this block".
- The heading's small line, 320 to 440, 100 and 200 %.
- 108 tests in 7 related files pass. The two Zone 2 tests lock in finding 4.

## Not tested
Pounds and Edge in the browser, the weekly review on screen, time zones and week borders, deleting and editing, the finish question at 200 %, the native app's tests.

## For the lead, not from this change
Home's title already breaks the same way: "Home" takes 3 lines at 360 px and 115 % text.
