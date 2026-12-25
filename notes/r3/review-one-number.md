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

---

# Second look: ee040011, 25 Dec

**Verdict: merge after small fixes.** All seven points are solved in what a member sees at rest; two spots and two lines of the pull request text remain. Pictures: `/tmp/relay-review/review-one-number/shots/`.

"Before" is my own merge of #712, #727, #724 and #694 without C8 (a9568403). It merges without conflicts.

## Fix before merging
1. **Train together contradicts itself.** With one warm-up and one working set ticked, the partner's view says "1 set" at the top and "one-mix's sets · **2 done**" on the card below (`partner.png`).
   `TrainTogetherPartnerView.tsx:587` counts every ticked row. Use `isCompletedWorkingSet` there.
2. **The cardio card forgets a waiting delete.** I deleted a push workout with a run in it. While Undo stood there, the heading went from 3 · 3 to 2 · 2 and the week row to "1 cardio", but the card kept "75 min · 2 sessions".
   `App.tsx:797` corrects the dashboard; `CardioScreen.tsx:176` does not leave out sessions with that `source_workout_id`.
   It lasts as long as the Undo message. If you leave it, take the delete out of the text below.
3. **Pull request text:**
   - The first line names what #727 needs, not what #712 needs. Add #684 and #695: both are open and in this branch.
   - "Train together no longer add in warm-ups" and "a workout waiting for Undo ... already out of the totals" are true only after 1 and 2.
   - The awards line can now say they were compared again on the final version.

## My first points
| Point | Now | Seen |
| --- | --- | --- |
| 1 Title | fixed | "Training" whole at 320, 360, 390, 440, at 100 and 200 % |
| 2 Cardio | fixed | heading 3, weeks 2 + 1, Home 2, card 2 sessions |
| 3 Block | fixed | "Workouts 4" in the summary, 4 in the heading |
| 4 Zone 2 | fixed | "– / 150 min · Set zones"; 75 / 150 once zones are saved, also in the review |
| 5 Offline | fixed | see below |
| 6 Friend, Train together | fixed, except fix 1 | profile "Workouts 4 · Last 30 days 4" |
| 7 Block's end | fixed | Home "planned to 22 Dec" |

## New parts
- **Finished without a connection,** on screen: heading 3 · 3 to 4 · 4, card 2 to 3 sessions, week row and Home 3 · 3, all at once. A run logged on the form offline then made it 4 · 5 in the heading and 4 cardio on the card, the week row and Home. After sending: the same, and the server agrees.
- **Train together,** two phones: the header and the partner's count read "0 sets", "1 cardio", still "1 cardio" after a warm-up, then "1 set", on both.
- **Unfinished workout question:** code and tests only.
- **Installed apps:** `workout_count` still says 5 beside the new 3, so an older app shows what it showed before. Every other difference in the server's answers is a new optional field.
- **Weekly review** matches Home and Training for last week and this week.

## Awards
Before against after on New, Regular, Heavy, Edge and a mixed account of mine: borders, badges, collection with challenges, unlocks and both streaks are identical. December's progress too, not compared for New. Records differ only in random ids.

## Text
- Normal size, 320 to 440: nothing cut in the heading, cardio card, week rows, block summary, finish question and exercise chips. At 320 the card's first line ends in a loose "·".
- 200 %: the changed texts are whole. Buttons beside them still run out ("Log cardio", the summary's and the finish question's); C8 changes no style of those buttons.

## Optional
- Heavy's dashboard grows from 1.47 to 1.61 MB, 109 to 112 KB compressed, mostly from `kind` on each calendar exercise.
- A friend's calendar still announces a run as "1 workout, 1 set" (named as a gap).

## Tests
199 web tests in 12 related files pass. Server: 51 tests in the block, calendar and cardio files passed, none failed, before my time limit cut the run; the last ones did not run. CI must show them.

Not done: a real installed build against the new server, pounds, time zones, the native app.
