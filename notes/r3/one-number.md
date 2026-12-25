# C8. One number, one meaning

Branch `feature/one-number-one-meaning`, folder `/home/user/wt/one-number`. Head ee040011, pushed. No pull request opened. First looked at as a80a8ebd (`r3/review-one-number.md`).
**Merged in this round, merge commits, no rebase:** #727 (holds #726, #699, #717, #698, #679, #680), #724, #694 (`exercise-list-one-glance`; the task called it #702, which is another one). #712 with #684 and #695 was in already. `merge-order.py --pairs` finds no pull request that still conflicts with this branch.
**Look at in the second look:** how the merges were settled (last section), and two small commits of my own:
- `535b516f` the question about an unfinished workout says the header's sets ("1 set logged"), not every ticked row; "1 warm-up" when that is all.
- `ee040011` narrow phones: "2 sessions" stays whole in the cardio card, a week's totals go under the week when both don't fit, "planned to 21 Dec" no longer leaves one word alone.
**PR text:** `/tmp/relay-review/pr/one-number.md`. **Pictures:** `media/one-number/`, four pairs at 360, 390 and 440. The before side is a build of #712, #727, #724 and #694 together without this change.
**Commands** (in `/tmp/relay-review/one-number/`): `servers.sh start 8405`; `mix/seed.py`, `mix/befriend.py`, `mix/week.py 8405` make the mixed accounts; `means.sh 8405` compares every number; `titles.mjs 8405` measures every tab's title; `wraps.mjs 8405 sample-regular` lists every text that breaks badly.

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
`means.sh`, build with all four merges (ed90bcab; only styles and one `<span>` came after), 390 px. Each line compares one number on 2 or 3 screens: Home, heading, week rows, strip, weekly review (this week and last), block, friend.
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
On the merged code (the machine was under heavy load, 40 to 60, the whole time):
- Web: AppWorkoutRecovery and AppFinishSummary 193 of 193; the eight files left over from last time, with block, profile and Home cards; #699's and #727's cardio, saved-data and Home tests; #724's missed-day tests; #694's list tests; App tests for the calendar, machine photos, opening data, confirmed saves, past workouts, startup; Train together. All pass, except one that ran out of its own 30 seconds: `AppExerciseSwap`, "asks every time, from every type to every other". With more time it passes (129 s here, 193 s on the build without this change).
- After the last commit (styles and one `<span>`): CardioScreen, AppCalendarDays, TrainingBlockSummary 50 of 50.
- Typecheck, eslint and prettier on the changed files, build.
- Server: cardio saves, week streak, training blocks, sharing, conditional dashboard and sharing, cardio zones, history windows, profile blocks; ruff.
- Native: blocks, home, training, cardio, train together, profile, deletion 203 of 203; logger, finish review, sessions, weekly review 63 of 63; typecheck.
- Screen: `means.sh`: 76 comparisons, 75 the same, the one from Los Angeles as before. `titles.mjs` as before. `wraps.mjs` at 320, 360, 390 and 440 px, 100 and 130 %: at normal text nothing on the changed screens breaks badly any more.
- The question about an unfinished workout, on screen with a warm-up and one set ticked and the clock moved on 5 hours: "1 set logged", like the header.
- Not repeated: the awards comparison (the reviewer's, on a80a8ebd; no reward code changed here since). Train together and the run finished offline are checked by tests, not on screen.

## Known gaps
- Older, not from this change: at 200 % and 320 px "Exercises" runs out of its tab button; the filter chips, this one included, are 35 px high; a friend's line on Home ("Tue · 5:15 PM · 13 sets") is cut at 320 and 360 (#692 changes that card).
- A week with nothing but cardio from an older app has no row on Training, so there the weeks add up to less than the heading.
- The strip's and goals' week comes from the server's day. For a phone on another day than the server's it can be the other week: seen with Los Angeles, "0 sessions" against 3 on Home and in the week row. #716 changes those lines to the member's own day; read in its code, not run together.
- "Log N workouts" borders count cardio-only workouts. The requirement may not change, so the number there stays larger.
- In the logger an entry of a cardio exercise is still a "cardio set" in the finish question, as its button says "Add set".
- A friend's calendar has only totals, so its hover text still counts cardio entries as sets.
- Native: what it shares and what is missing is one line in `mobile/PARITY.md`.

## How the merges were settled
- **#727/#699 `CardioScreen`, `CardioWeekStripCard`:** its card, which stands while the figures load. My goal row moved into it: `zoneMinutes`, the meter only with zones, else "Set zones". The dialog is rendered beside the card.
- **`HistoryScreen`:** its `reads`; the heading is "Your workouts" while the dashboard is missing, else `loggedTotals`. **`CardioGoalCard`:** both imports.
- **#727 `App.tsx`:** its `cardioPreferences` go into `savedDashboard`; `shownDashboard` below leaves out the workout waiting for Undo.
- **#724 `WorkoutLoggerScreen`:** its set time and `loggedLater`; `completedSets` and `completedReps` are gone, nothing used them.
- **#694 `ExerciseLibraryList`:** its layout; "Not in this block" in one piece like its other short parts. Two lines of my test now expect its unbroken spaces.
- Not a pull request yet: `editing-cardio-shows-cardio` meets the logger too: keep its `cardioFigures`, drop `completedSets` and `completedReps`.

## Two faults I met that are not from this change
- `CardioScreen.test.tsx` could end with "scrollIntoView is not a function" although all tests pass, which fails the run. I took the one-character fix from `no-false-empty`, letter for letter, so CI does not trip on it here.
- `FriendsActivity.test.tsx` and `SharedWorkoutHistory.test.tsx`: the first test that opens the reaction picker fails on this machine under load, on C7 too, because the picker's first load takes longer than the test's one second. Alone, the next test fails the same way. CI is quicker.

## What a reviewer should attack
- `means.sh` with an account of your own: cardio under a minute, a cardio-only workout left unticked, a week that starts on Sunday.
- The delete with Undo, then a second delete before the first toast ends.
- "Set zones" on Training: set them, and the dash should turn into minutes on all screens.
