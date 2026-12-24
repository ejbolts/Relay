# Review of B1, `feature/no-false-empty` at f61e17c8

**Verdict: merge after fixes.** The promise mostly holds on Home, Training and Body, and it is not slower. But starting after 10 s now plans workouts from months-old sets, and a few false texts and one hidden error remain.

Scripts and logs: `/tmp/relay-review/no-false-empty/review/` (sample-regular unless named).

## Must fix

1. **Start after 10 s plans old weights, and they stay (new).** `late.mjs 8320 16000`, base on 8319: no saved copies, workouts answer after 16 s, Start tapped at once.
   - Branch: opens at 14 s with 57.5 kg x11/9/10, from 26 September. After the answer the heading says "stay at 67.5 kg", but the sets keep 57.5 kg.
   - Base: waits, then opens with 67.5 kg x7/10/10, from 16 December. It uses the old sets only when the read fails.
   - Picture: `/tmp/relay-review/no-false-empty/review-late-start.png`. Until the answer the logger can also say "No previous entries for this exercise yet." (`WorkoutLoggerScreen.tsx:3960`).
   - Cause: `App.tsx:664`. Suggestion: planned starts keep waiting while the dashboard or workouts are `waiting`; Empty already starts at once. Add a test.
2. **Home's Zone 2 card still makes a false claim.** With the dashboard failed, or slow past 10 s, it says "Set a weekly goal in Cardio" to an account with a 150-minute goal (`TodayScreen.tsx:820`, `cardioZones.ts:43`). The card is optional and the base does the same, but it is the promised fault. `five.mjs 8320 sample-regular fail /api/dashboard out.json 1`.
3. **The dark red box shows more often.** Training, Exercises and Body draw it where the base showed a white toast. Merge `feature/readable-errors-and-colours` first (`lightMode.css:287` fixes it).

## Should fix

4. **An error can be out of sight.** When only the workouts fail, Training drops the toast (`App.tsx:1482`), but the card sits below the calendar, behind the tab bar at 390x844. Put it above the calendar.
5. **Body says "Set a goal" to someone with a goal** until the goals arrive, and for good if that read fails (`BodyCompositionScreen.tsx:443`). Same on the base.

## Optional

6. Try again drops keyboard focus to the page, because the button is disabled (`LoadProblem.tsx`).
7. Not needed for the promise: the abort signals through `api.ts`, `bodyMeasurementStore.ts` and `firstHome.ts` (they stop doubled requests), and the special case at `App.tsx:1498` (removing it broke no test in the two files run). By reading: Try again restarts all five reads, so a slow download starts over.

The central rule in `homePendingReads.ts` is sound; I found no simpler one.

## Your questions

- **Wrong day, second or lost workout:** no worse than the base in what I tried. With the split moved elsewhere and slow answers, both builds opened the old day. With sample-edge's workout on a silent server, Start stopped at "Workout unavailable" and that workout came back intact.
- **Speed:** no slowdown found (sample-heavy, 4x slowdown, 19 pairs per tab, load 48 to 60, wide overlapping ranges). Medians, base then branch: Body 2,008 and 2,228 ms, then 1,084 and 1,014; Training 2,781 and 2,519, then 1,637 and 1,648. Main-thread work differs by under 4%.
- **Weekly review popup:** `appNotices.ts:45` gives up after 4 s and treats "unknown" as "not seen". Shown on the base: notices held 9 s, popup at 8.9 s. By reading, `App.tsx:2640` also does not wait for `announcement.checked`; holds up to 3.9 s did not open it.
- **Tests:** breaking the empty-log and "Not logged today" checks was caught both times. No existing test was weakened.

## Tested and fine

- Each of the five reads failing and hanging alone, all 18 Home cards on, text recorded about every 40 ms: only the claims above. Thirteen others hanging, less closely.
- Offline with copies. Try again tapped twice: one read each.
- Switching from sample-heavy to sample-new: no foreign figures, no placeholder left.
- Training's layout shift: 0.144 before, 0 after. 320 and 440 px, 200% text, dark, reduced motion, at most two alerts.

## Not tested

Real phone, Safari, a real screen reader, full suites, typecheck, lint. At times I ran more than two heavy jobs at once, adding noise.

## Pictures for the pull request

`loading-home-could-not-load-all` and `loading-training-could-not-load-all`, before and after, at 360x780, 390x844 and 440x956. Retake "after" once fix 3 is in.
