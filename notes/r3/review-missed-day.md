# Review A12 "A missed day opens with its plan" (c4075ecb on develop 6b2d36a1)
Independent review, 24 Dec 21:36-22:05 UTC, sample accounts, own servers and browser. Scripts, outputs, pictures: `/tmp/relay-review/rv-missed/`.

**Verdict: merge after two small fixes (1 and 2).** I found no wrong plan, no wrong date and no made-up time.
1. Ticking a set of a missed day still starts the rest timer.
2. The menu still offers "Pause workout", and the header then says "Add time • Paused".
3 to 6 are small and can follow. The three extra style passes per tick do not come from this change: they fit one more second of clock in the measured window.

## Findings
**1. Should fix: the rest timer runs.** Tick a set of Monday's workout on Thursday: "1:57" starts and the tab reads "Resume active workout, rest 1:49 left". Base does the same, but this change
promises "no running clock". `startRestTimer` (`WorkoutLoggerScreen.tsx:1281`) does not look at `loggedLater`. I saw the countdown, not the alert at its end. (`shots/rest-ticked-390x844.png`)

**2. Should fix: "Pause workout".** Header: "Mon 21 Dec · Add time • Paused · 0 sets", in gold (`shots/pause-paused-390x844.png`). Leave the item out of `LiveWorkoutHeader`'s menu when
`loggedLater`. Also, in dark mode "Add time" is green like a running clock (`shots/header-dark-320.png`); in light it is grey.

**3. Optional:** after 4 hours the "Unfinished workout" question says "Started Thu, Dec 24 … ended 12:00 PM" and does not name Monday (`shots/inactive-dialog-390x844.png`). It saves right.

**4. Optional:** the saved day reads "Upper body · – · at 83.3 kg BW" (`CalendarDayDetail.tsx:63`). Leave an unknown time out, as `HistoryWorkoutCard.tsx:144` does.

**5. Optional, name it in the reference:** changing the date switches the clock. 50 minutes trained today, then the date set to yesterday: "Live 50:10" becomes "Add time" and no time is saved
(base: 51 min). Setting the date back brings the clock back. I think the rule is right.

**6. Optional:** at load 50, 2 of the 3 `AppMissedDay` tests ran out of vitest's 5 seconds; alone all 3 passed. Other App-level test files allow 30.

Known limits, fine with me: a phone that goes from Los Angeles to Sydney mid-workout loses the clock (+3 to +7 hours do not). At 200% text "Empty" is pushed out of the button row
(`pulse.css:672`, shared and older than this branch).

## The questions asked
- **Which plan.** 3,923 random splits (both kinds, skips, mixed days), 87,508 missed days: same days and types as develop, each with a split day of that type. Marks come from the split as it is
  **now**, so an edited split shows its new version on old days, as before. Without `step`, an unclear day gets no split day rather than a wrong one. Deload blocks change nothing (from reading).
- **90×12, then "try 92.5".** Right: both use only training up to that day. The sheet shows the last best set, the logger the next step, as Up next does. "Try" reads a little odd for a day
  already trained, and ticking without looking saves 92.5. Not a reason to hold it back.
- **Clock rule.** Started 00:20 for the evening before: "Live 30:12", saved as 30 min on the 23rd, no clock times. The rule counts to 05:59. A typed time survives a reload; 0 clears it. Left alone
  for 4 hours: saved on its day, no time. The workout prepared for auto-save has no time either (I did not wait for the server to save it).
- **#716.** Merges without conflict; the 62 split tests pass on the merge.
- **Saved without a time.** Training time, borders and badges: no figure changed for one extra workout without a time. Early and late borders read the start time, so typing late at night no longer
  counts as late training. The CSV export works.
- **409.** Only when the repeat carries the same live revision (from the code); a plain repeat as "1 min" got the saved workout back. Fine as a known gap.
- **Native app** (from reading): one change without a screen change, a running clock and then "–" after finishing. `PARITY.md` says so.
- **Tapping the day again** while logging it goes back to the workout.

## Speed
Page clock moved by hand, six ticks on `sample-edge`, one run a side, this change / base: React commits 104 / 102, style passes 64 / 64, layouts 39 / 48. Each second with a rest running costs
2.9 / 2.8 layouts and 5 / 5 commits; nothing with the clock stopped. The bench counts "tap plus 2.5 s", so a slower tap catches one more second: about three layouts, as in 27 against 24.
I did not time 531 against 274 ms again.

## Looked at
Sheet at seven widths from 320 to 440, header at 320, 360, 390 and 440, light and dark: nothing cut, no sideways scroll, header on one line.

## Not checked
Train together, the feed, streaks and record dates (builder's table only), the native app on a device, Safari, an older app's queue, a by-date split or a skip in the browser.
