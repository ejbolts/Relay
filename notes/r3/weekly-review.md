# C11. A weekly review that is fair to lighter weeks

Branch `feature/kinder-weekly-review`, worktree `/home/user/wt/weekly-review`, on `origin/develop` 6b2d36a1.

## What changed
- **Less is grey, never red.** `reviewDelta` marks a change the good way as good and the other way as neutral, so workouts,
  sets, volume, records, muscles at goal, sets per muscle, cardio and zone minutes are green for more and grey for less.
  Nothing produces the red tone any more, so its type and style are gone.
- **Deload line.** "Deload week." shows under the dates when at least 4 of the week's 7 days lie between a
  deload block's start and its planned end (`deloadWeek`). Weeks after the planned end, blocks without a planned end, and
  a deload cut short by the next block do not count. "Lighter on purpose." is added only when both sets and volume are below the
  week before (`reviewDeloadText`).
- **Body weight.** Green only when the week's average moved towards the goal in force at the end of that week (`movedTowardsGoal`, a small
  pure function in `bodyMeasurementHistory.ts` that Home and Body can import). Neutral without a goal, when moving away, and
  once a loss or gain goal had already been reached. A goal reached during the week and replaced later that week (or the same day)
  counts too. Screen readers hear "…, towards your goal".
- **Words.** "All 6 in Progress" is now "All 6 in Exercises", the tab it opens.
- **Wrapping.** Exercise names take a second line instead of "Standing Calf Ra…"; the record's kind and date have their own
  lines and are no longer cut; the bodyweight sits under the value. A volume is never split from its unit or mid-number.
- **Large text.** In a record row the value, then the trophy, moves to its own line when it no longer fits; names break only
  between words and are shown whole at 200%. Block headings, muscle rows and zone rows wrap instead of spilling.
- **Contrast (corrected).** Green on the light tiles is 5.11:1 as the reviewer measured (5.09:1 in my own measurement); my earlier
  5.46:1 came from a week whose tiles held no green. Lowest over 5 styles x 6 accent colours: green 4.51:1 (light stained tile, coral
  accent), grey 5.97:1. Before, by calculation on the light tiles: grey 4.32, green 4.15.
- One read of the weight goals now serves the whole review (it was in the training block row). This device's saved copy is shown
  first, so the colour is right offline and on a slow link; the server's answer replaces it.

## Files
`frontend/src`: weeklyReviewDisplay.ts, weeklyReview.ts, trainingBlocks.ts, bodyMeasurementHistory.ts,
WeeklyReviewSummary.tsx, WeeklyReviewBrowser.tsx, WeeklyReviewBlock.tsx, weeklyReview.css, and tests in weeklyReview, weeklyReviewDisplay (new),
bodyMeasurementHistory, appNoticeRules, WeeklyReviewBrowser, WeeklyReviewBlock. Also release.json, docs/RELEASE-NOTES.md,
docs/TECHNICAL-REFERENCE.md, README.md, mobile/PARITY.md. No backend change and nothing under `mobile/src`.

## Decisions to know about
- Body weight moving away from the goal is grey, not red: the task only asked for green towards the goal, and the review
  showed no red there before.
- After a goal has been reached, losing (or gaining) more is grey here, while Body's history still marks it as going the good way.
- A deload that was not lighter than the week before (for example after a week off) says only "Deload week."
- At 320 px an 8-digit pound volume (sample-edge only) moves to its own full-width tile.

## Checks run on the final code (commit 01713927)
| Command | Result |
| --- | --- |
| `npx vitest run` on 17 files: the related ones and `releaseBuild.test.ts` | 173 passed (`--testTimeout=60000`, machine at load 35-45) |
| `npx vitest run` on `AppLaunchPrompts`, `FinishedWorkoutPopup`, `appNotices`, `finishedWorkoutQueue` | 44 passed (`--testTimeout=90000`) |
| `npx tsc -b`, `npx vite build` and `scripts/precompress-assets.mjs`; `npx eslint` and `npx prettier --check` on the changed files | passed |
| Four deliberate breaks of the goal rule (goal at the start of the week, no reached goal, any first goal, weigh-ins after the change) | each caught by a test |
| `wrap-check.mjs --screens inbox,finished` against the baseline, 6 widths | 4 fixed, 1 new: "Incline Dumbbell Press" whole on two lines at 320-360, where it was cut |
| `npm run typecheck` in `mobile/` | passed |
| `npx jest` on `src/features/review`, `blocks`, `body` in `mobile/` | 100 of 100 passed |

`prettier --check mobile/PARITY.md` warns, as it does on the base.

## Evidence
- `/tmp/relay-review/media/weekly-review/`: 4 pictures at large text (130% at 320 px, 200% at 390 px, before and after) and 24 pictures, before and after at 360x780, 390x844 and 440x956, light and dark, for a
  deload week and for this week so far (sample-regular, same data on both servers).
- `/tmp/relay-review/weekly-review/`: sweep logs (`sweep-*.log`), contact sheets `s1.png` to `s6.png`, `flow-*.png` (starting a deload
  from the app), scripts.
- Wrap rules over 23 widths (320 to 440 in steps of 10, the phone sizes between, 466, 669, 690, 1440): the base cut names and dates up to
  384 px; after, the only new note is a name on two balanced lines ("Standing / Calf Raise"). The touch-size notes and the number on the border artwork appear on the base too. Base sweep: sample-regular, light.
  After: sample-regular and sample-edge light and dark, sample-heavy dark.
- Large text, sample-regular at 100%, 130% and 200% x 320, 360 and 390 (sample-heavy at 130% and 200%): no overlap, no word broken and
  nothing outside its row, except in Collection (below). The base cut names to "D…" and split figures ("20. / 0 t") at 130%,
  and showed no names at all at 200%. At 100% the retaken pictures match the
  previous ones pixel for pixel, apart from the glow on an animated border.
- Weight colour in the running app: green while the goals request was held back, and green offline.
- No new console errors. sample-edge logs one 404 on the base as well.

## Not verified, and gaps
- Still there at large text, as on the base, and left alone: in Collection at 200%, names shrink to "Chr…" or
  disappear beside "+0.04 × body weight", which runs past its row at 360 px and out of the pop-up at 320 px; the close button covers part of the title at 200% on 320 px.
- Real phones, and the native app beyond its tests and typecheck.
- sample-new and sample-admin: their reviews were not opened after the change.
- The week arrows (and the narrow "Body" link) are under 44x44 on the base too; left alone.
- The deload line was seen in the app for sample-regular (block set through the API) and sample-heavy (started from the app). Cases such
  as a deload cut short, or starting on a Thursday or Friday, are unit tests only.


## Draft of the PR text
### What changed and why
The weekly review marked less training in red ("−2 workouts, −37 sets") and never looked at a block's deload mark, so a
planned easy week, a holiday or a half-finished week read as a failure. Less is now grey with its minus sign, more stays
green, and a planned deload week says "Deload week.", with "Lighter on purpose." when its sets and volume were lower. The line stops at the planned end, because a block
runs on until the next one starts. A change in body weight is green only when it moves towards that week's goal, and uses the goals saved on the device until the server answers.
The link to every record is named after the tab it opens (Exercises), and record names, dates and volumes are no longer cut
or split on narrow phones. With large text, rows wrap instead of overlapping.

Screenshots: embed the before/after pictures of the deload week and of large text.

### How it was verified and how to try it
Unit and component tests cover a lighter week, a deload week, the weeks after a deload ends, and goals to lose, gain and
keep. Driven in the built app with the sample accounts: finish a block, choose **Deload week first**, then open the review from
Notifications and step to this week. The review was checked at 320 to 440 px in steps of 10, at every phone size of the
review and at 1440 px, in light and dark.

### Risks
Low: display rules only, no API or stored data. The colour rule is shared, so it also reaches the native app. The finished
workout pop-up uses the same two colours, so its grey and green are slightly darker in light mode. Losing or gaining more after a goal
has been reached is grey here but still marked as good in Body's history; one shared rule for both comes in a later change.

### Android and iOS
Suggestion, not tested on Android/iOS: the native weekly review gets the grey for less through the shared rule. It still needs
its blocks and weight goals passed to `weeklyReview` for the deload line and the weight colour, and still says "in Progress".
Recorded in `mobile/PARITY.md`.

Platforms: web (mobile gap recorded in mobile/PARITY.md); the colour rule reaches both.
