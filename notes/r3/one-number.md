# C8. One number, one meaning

Branch `feature/one-number-one-meaning`, folder `/home/user/wt/one-number`, stacked on C7 (`feature/first-workout-counts`, 2c692b5f, #712). Pushed. No pull request opened.
Head fbb6603f, after the review of a80a8ebd (`r3/review-one-number.md`). Safe stop at 22:20 UTC: pushed, nothing uncommitted, servers and browsers stopped.
**Done:** all three must-fixes, all five should-fixes, the wider pair script, tests, PR text, pictures of Training, the block and Home's friends.
**Left:** (1) measure the small texts again, for the new "Set zones" line; (2) the list and logger pictures are from a80a8ebd, whose screens this round did not change. (3) one test failed in a loaded run and its name was cut from the log; I ran seven of the fifteen files again (105 of 105), not the other eight. Run them. Then the second look.
**Next commands:** `cd /tmp/relay-review/one-number && ./g.sh v7.log '' src/SharedWorkoutHistory.test.tsx src/WeeklyReviewBlock.test.tsx src/WeeklyReviewBrowser.test.tsx src/WeeklyReviewCollection.test.tsx src/trainTogetherView.test.ts src/workoutHistory.test.ts src/weeklyReview.test.ts src/trainTogether.test.ts`, then `./servers.sh start 8405 && node narrow.mjs 8405 > narrow-new.log; ./servers.sh stop 8405` (the build in the folder is current).
**PR text:** `/tmp/relay-review/pr/one-number.md`. **Pictures:** `media/one-number/`, pairs `before-…`/`after-…` at 390 px.
**Commands** (in `/tmp/relay-review/one-number/`): `servers.sh start 8405`; `mix/seed.py`, `mix/befriend.py`, `mix/week.py 8405` make the mixed accounts; `means.sh 8405` compares every number; `titles.mjs 8405` measures every tab's title.

## The meanings now
| Word | Means | Where |
| --- | --- | --- |
| Workouts | workouts with strength work; cardio-only ones are cardio | Home (total, this week, average), Training (heading, weeks), weekly review, block (summary, list, year), friend's profile and friends list, calendar labels |
| Cardio | one session per cardio exercise of a minute or more, also inside a workout | Home, Training (heading, weeks), cardio strip, profiles |
| Sets | ticked working sets of strength exercises | logger, finish question and popup, Home's friends card, feed, weeks, review, block, Train together |
| Zone minutes "–" | not known: no heart-rate zones and no zone picked by hand | Home, Training, Cardio trend, weekly review, friend's goals |

## The review's points
1. **Title.** Training's header uses the rule #692 gives Home: the small line across, then title and buttons, which drop to their own row when both don't fit. Measured at 320 to 440 px and 100, 115, 130, 150 and 200 %: Training, Exercises, Social and Body are one line everywhere, no overlap, no button off the screen; Training also at 669, 690 and 1440. At 320 and 200 % the gear reaches 12 px past the cards' edge.
   Profile opens with another header and was not measured.
   Home: #692 solves it (measured on its build: one line at every size), so nothing is changed here. Without #692 Home still breaks on this branch.
2. **Cardio.** Week rows, the heading and Home count sessions the same way. Push with two run entries is 1 cardio; an upper-body day with a run and a walk is 2.
   I also found a third case: older apps could save cardio without any workout (the Regular, Heavy and Edge accounts have only that). Home's total counted it, Home's week and Training's weeks did not. The dashboard now sends those days (`cardio_dates_without_workout`, from rows it already loads), and both add them.
3. **Block.** New optional `strength_workout_count` beside `workout_count`, also in the list and "before the first block". Summary, list and year show it.
4. **Zone 2.** "–" with "Set zones" under it on Training; Home's card says "Set heart-rate zones". New optional `zones_set` on each goal; an older server behaves as before.
5. **Run finished offline.** Counted in the heading at once. A10 does not change those lines.
6. **Friend's profile.** Last 30 days leaves out cardio-only workouts too (`recent_strength_workout_count`), also in the friends list.
7. **Train together.** `partnerSetsLabel`: "2 sets", or "1 cardio" while that is all. The deck still flashes on every tick.
8. **Block with two ends.** Home says "8 weeks · planned to 20 Dec", like the summary.
- **Also:** "1,652 workouts" has its comma. While a deleted workout waits for Undo, heading, Home and calendar leave it out like the list does (before, they still counted it).

## How it was compared
`means.sh`, final build, 390 px. Each line compares one number on 2 or 3 screens: Home, heading, week rows, strip, weekly review (this week and last), block, friend.
| Run | Same | Different |
| --- | --- | --- |
| Mixed account in pounds: start, after adding a run to a workout, waiting for Undo, after Undo, deleted, friend's view | 34 | 0 |
| Edge / Heavy / Regular (Heavy: first 12 pages, so its weeks are not added up; its own blocks are not compared) | 10 / 9 / 9 | 0 |
| Phone in Auckland, Monday 01:00, while the server's day is in the same week | 9 | 0 |
| Phone in Los Angeles, Sunday 04:00, while the server is already in the next week | 4 | **1**, see the gaps |

The phone's clock was set back to 20 December for the last two; the server's was not. The offline run and Train together are checked by unit tests, not on screen.

## Where I differ from the proposal, and why
- Block totals are not cut (challenge 1); the heading says what they cover, also when the next block started early or late.
- "In this block" stands above the four bests instead of in one tile, where it would wrap at 320.
- The list's options button keeps its name for screen readers and gets only the dot. The chip beside it is announced as "Showing Base block only. Show all time."

## Existing tests I changed, because the wording or rule changed on purpose
- `AppWorkoutRecovery`: "2 of 3 working sets ticked". `CardioScreen`: "60 / 150 min" (the fixture's own count). `trainingBlockStats`: a day inside the block.
- `trainingSummary`: the week header's finisher counts, "3 cardio". `TrainTogetherLive`: bench and a run are "1 set", a run alone "1 cardio". Two block tests: "planned to".
- `test_training_blocks`: the summary has the new field.
- **`mobile/`, one expected value:** `src/features/blocks/blocks.test.tsx`, "planned to 15 Nov". No source file changed.

## Rewards, old apps, speed
No record, border or badge rule is touched. No migration. `workout_count`, `recent_workout_count` and `workouts_this_week` keep their meaning for older apps; every new field is optional and stands beside them. No new query.

## Checks
- Web, after the last code change: AppPastWorkoutEditing, AppCalendarDays, AppMachinePhotos, HomeInsightCards, trainingSummary, workoutDeletion, TrainTogetherLive 123 of 123; homeStats, homePendingWorkouts. Typecheck, eslint on changed files, build.
- Web, before the last addition (cardio without a workout): CardioScreen, CardioGoalCard, WorkoutCalendar, TrainingBlocks, TrainingBlockSummary, TrainingBlockYear, SharedProfileFilters, weekly review, AppTrainTogether, pendingWorkoutPreview, socialShared, trainTogether: passing, except one failure whose name I did not see (Left, 3).
- AppWorkoutRecovery (187 of 187) was last run on a80a8ebd; not again in this round.
- Server: history windows, training blocks, sharing, conditional dashboard, cardio zones, training time, reactions, profile blocks.
- Native: blocks, home, training, cardio, train together, profile, deletion 202 of 203. The one ("while it loads, Up next keeps its shape") passes alone. Run before the last addition, an optional argument; its typecheck was run after.
- Awards were compared by the reviewer on a80a8ebd; this round touches no reward code, and I did not compare them again.

## Known gaps
- Older, not from this change: at 200 % and 320 px "Exercises" runs out of its tab button; from 130 % "min · 1 session" wraps in the cardio strip.
- A week with nothing but cardio from an older app has no row on Training, so there the weeks add up to less than the heading.
- The strip's and goals' week comes from the server's day. For a phone on another day than the server's it can be the other week: seen with Los Angeles, "0 sessions" against 3 on Home and in the week row. #716 changes those lines to the member's own day; read in its code, not run together.
- "Log N workouts" borders count cardio-only workouts. The requirement may not change, so the number there stays larger.
- In the logger an entry of a cardio exercise is still a "cardio set" in the finish question, as its button says "Add set".
- A friend's calendar has only totals, so its hover text still counts cardio entries as sets.
- "This workout was left running … 3 sets logged" still counts every entry it would save, warm-ups included.
- Native: what it shares and what is missing is one line in `mobile/PARITY.md`.

## Merging (merge-tree with all 44 open PRs and the newer branches, 21:55 UTC; conflicts C7 alone does not have)
- `no-false-empty` (and what is stacked on it). HistoryScreen: keep its `reads`, `dashboardMissing`, `workoutsMissing`, drop `totalWorkouts`; the heading becomes `dashboardMissing ? 'Your workouts' : loggedTotals(historySummary, cardioTotal, workouts)`.
  CardioScreen: take its `<CardioWeekStripCard …>`, give it `onSetZones={() => setZoneSettingsOpen(true)}`, move `{zoneSettings}` after it, and take my goal row (`zoneMinutes`, "Set zones") into `CardioWeekStripCard.tsx`. CardioGoalCard: keep both import lines.
- `cardio-without-signal` (A10), App.tsx: keep its `cardioPreferences` and call the memo below it `savedDashboard`; my `shownDashboard` follows further down.
- `missed-day-plan` and `editing-cardio-shows-cardio`, WorkoutLoggerScreen: keep their new lines (`loggedLater…`, `cardioFigures`); drop `completedSets` and `completedReps`, nothing uses them any more.
- `exercise-list-one-glance`, ExerciseLibraryList: keep its layout; its 'Not trained' becomes `untrainedLabel`. In the test, keep both sides' imports.

## Two faults I met that are not from this change
- `CardioScreen.test.tsx` could end with "scrollIntoView is not a function" although all tests pass, which fails the run. I took the one-character fix from `no-false-empty`, letter for letter, so CI does not trip on it here.
- `FriendsActivity.test.tsx`: the first test that opens the reaction picker fails on this machine under load, on C7 too, because the picker's first load takes longer than the test's one second. Alone, the next test fails the same way. CI is quicker.

## What a reviewer should attack
- `means.sh` with an account of your own: cardio under a minute, a cardio-only workout left unticked, a week that starts on Sunday.
- The delete with Undo, then a second delete before the first toast ends.
- "Set zones" on Training: set them, and the dash should turn into minutes on all screens.
