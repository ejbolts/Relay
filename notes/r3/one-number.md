# C8. One number, one meaning

Branch `feature/one-number-one-meaning`, folder `/home/user/wt/one-number`, stacked on C7 (`feature/first-workout-counts`, 2c692b5f, #712), because both change the finish question. Pushed. No pull request opened.
Head ce8eb2f0. Servers stopped, nothing uncommitted (17:14 UTC, stopped for the usage limit).
**Done:** code, tests, docs, browser check of every number below at 390 px, build.
**Left:** (1) pictures: `one-number/runs.sh 8405 after` again on the final build, look at them, copy the pairs to `media/one-number/`. (2) All of `AppWorkoutRecovery.test.tsx`. (3) A look at the final
Training header and finish question; both were only measured since their last CSS change. (4) A look in dark.
**Do not trust yet:** the `-after-` files in `one-number/shots/` for Training, the exercise list and the finish question: they show the cut heading and the lone "count." from before the last two fixes.
**Commands:** `/tmp/relay-review/one-number/servers.sh start 8405` (this change) or `8406` (C7), one at a time; `narrow.mjs` measures the texts, `cal.mjs` the calendar day.

## What changed, with the same data on both sides (`sample-regular`)
| Number | Before (C7) | Now | Agrees with |
| --- | --- | --- | --- |
| Training heading | 43 workouts logged | **43 workouts · 18 cardio logged** | Home's profile card: 43 and 18 |
| Same friend's workout on Home | 17 sets | **12 sets** | Social: 12 sets |
| Logger header after one warm-up and two sets | 3 sets | **2 sets** | Finish popup: 2 sets |
| Finish question | 3 of 20 sets ticked | **2 of 15 working sets ticked**, below it "1 of 5 warm-ups ticked. Unticked sets won't count." | Finish popup: 2 sets |
| Zone 2 on Training, no zones set | – / 150 min | **23 / 150 min** | Home's Zone 2 card: 23 / 150 |
| Finished block | 23 Nov – 20 Dec 2026 · 4 weeks | **23 Nov – Today · planned to 20 Dec** | its totals, which run on until the next block |
| Run of four entries on a calendar day | Running 4 sets | **Running Cardio** | the rest of the app: cardio is not sets |
- Reps in the logger count like Sets: working sets only. While only cardio is ticked, the header says "1 cardio" instead of "0 sets".
- **Exercise list.** While a block is chosen: "Not in this block" instead of "Not trained", and a pressed chip "This block" or "Past block" first in the row. One tap shows all time.
- **An exercise's bests** say "In this block" above the four tiles while a block is chosen.
- **Tour:** "Open Friends to search for people and answer requests." The control it named is gone.

## Where I differ from the proposal, and why
- Block totals are not cut (challenge 1); the heading says what they cover, also when the next block started early or late.
- The proposal says "Best est. 1RM in this block". All four tiles are limited to the block, so one line stands above them; in the tile it would wrap at 320.
- Challenge 2 says the Training heading fits at 320. It did not: it was cut at 360. The small line now spans the header's full width, as on Home (`pulse.css`).
- The list's options button keeps its name for screen readers and gets only the dot. The chip beside it is announced as "Showing Base block only. Show all time."
- C7's reviewer asked for the calendar day. The server sends each exercise's `kind` as an extra optional field; `set_count` keeps its meaning for older apps.

## Where the rules live
`workoutSetCounts.ts` (new, shared): the logger's counts, the finish question, calendar lines. `loggedTotals` in `trainingSummary.ts`, `summaryRange` in `trainingBlockStats.ts`, `friendSession` in `friendFeedData.ts`.
"One test per pair" is in `workoutSetCounts.test.ts` (logger, finish popup, history, feed, Home on one workout), `trainingSummary.test.ts`, `trainingBlockStats.test.ts`, `CardioScreen.test.tsx`.

## Existing tests I changed, because the wording or rule changed on purpose
- `AppWorkoutRecovery`: "2 of 3 sets ticked" is now "2 of 3 working sets ticked".
- `CardioScreen`, two tests: "– / 150 min" is now "60 / 150 min", the fixture's own count.
- `trainingBlockStats`: the "7 Sep – 1 Nov 2026 · 8 weeks" case now looks at a day inside the block; the finished cases are new.

## Rewards, old apps, speed
No record, border or badge rule is touched. No migration. The one server change adds a field and no query. The logger's counts are one pass over the sets already in memory.

## Native app
No `mobile/` source or test changed. It gets two things from the shared rules: working sets on the friends card and the block's dates. The rest is one line in `mobile/PARITY.md`.
Jest: blocks and social 135 of 135, home and training 90 of 90. Typecheck fine. The first group ran before #684 came in with C7; nothing in it touches those screens.

## Checks
- After C7's new head was merged in: 9 rule, calendar and set files 141 of 141; TrainingBlocks, the exercise list and its page, machine weights and AppStartup 104 of 104; backend `test_history_windows` 5 of 5.
- Before that merge: CardioScreen, trainingSummary, trainingBlockStats, LiveWorkoutHeader, TrainingBlockSummary, appGuideState all pass. AppWorkoutRecovery only the 34 tests on
  finishing and ticking, AppMachinePhotos only 35. FriendsActivity 15 of 16 (see the faults below).
- The chip's test fails without the fix for rows that kept their old words. The other new tests were not run against the old code.
- `npm run build` fine on a3fdb590; after it only CSS changed, and `vite build` is fine on that. eslint, prettier and ruff fine on the changed files. Full suites not run (CI).
- Browser: all pairs before and after at 390; at 360 and 440 the same numbers. Texts at 320 to 1440 and 100, 130 and 200 %: nothing cut, no sideways scroll. The heading is one line up to 130 %.
  At 200 % the live header takes 2 lines at 1440. No console errors except a 404 on both sides in runs where my script had just deleted a block or workout; I take that to be the cause.

## Known gaps
- Cardio rows in the exercise list always show all time, also under "This block": their summaries come from the Cardio page. As before; in the reference.
- A friend's calendar has only totals, so its hover text still counts cardio entries as sets.
- "This workout was left running … 3 sets logged" still counts every entry it would save, warm-ups included.
- In the narrow list rows "Not in / this block" can take two lines. The branch `exercise-list-one-glance` gives that line the full row.
- The words "Finished … ended 20 Dec" on Home's block card stay; only the summary says what is counted.

## Merging (merge-tree, 17:14 UTC, conflicts C7 does not have)
- `exercise-list-one-glance`: ExerciseLibraryList and its test. Keep its layout and use `untrainedLabel` for its 'Not trained'; add `untrainedLabel` to the memo's list, or the rows keep old words.
- `no-false-empty`: App, CardioScreen, HistoryScreen. `repeat-workout`, `search-sessions`: HistoryScreen. `missed-day-plan`: WorkoutLoggerScreen. `home-text-in-one-piece`: pulse.css. I have not looked at these five.
- D11 also plans to correct "Find" in the tour; the branch did not exist when I looked.

## Two faults I met that are not from this change
- `CardioScreen.test.tsx` can end with "scrollIntoView is not a function" (`CardioScreen.tsx:149`) although all tests pass; the same on C7 without my change. Vitest then reports an error.
- `FriendsActivity.test.tsx` "opens comments without the reaction picker" failed in every full run, on C7 without my change too, waiting for the picker. I did not find out whether it is only the load.

## What a reviewer should attack
- The finish question with only warm-ups or cardio left unticked, supersets, and a missed attempt (0 reps): it counts nowhere, as in the popup.
- The chip: tap it with a block in the past, then open an exercise. Both share the choice.
- Training's header at 320 to 440 with the bell, the photo and the gear.

## Pull request text
**Title:** One number for one thing

**What changed and why**
The same workout could show two numbers: 17 sets on Home and 12 on Social, 3 sets in the logger and 2 when you finished. Now they match.
- The logger, its finish question and Home's friends card count working sets. Warm-ups and cardio are named beside them, not added in.
- Training's heading shows the same two totals as Home, for example "43 workouts · 18 cardio logged".
- Zone 2 minutes show on Training before you set heart-rate zones, as they already did on Home.
- A finished block shows the dates its totals cover. A calendar day says "Cardio" instead of "4 sets" for a run.
- When the exercise list only shows one block, it says so: "Not in this block", and a "This block" button that brings back all time with one tap.

This goes on top of "A first workout that counts" (#712), which must be merged first.

**How it was verified and how to try it**
I compared each pair of screens on the same sample account, before and after. One test per pair keeps them equal.
To try it: tick a warm-up and two sets, leave the rest, and tap Finish. The header, the question and the summary all say 2.

**Risks**
The set count in the logger no longer goes up when you tick a warm-up. Some numbers get smaller, because warm-ups were counted before. No saved data, record, border or badge changes.

**Android and iOS**
The app gets the friends card and the block dates with its next build. The rest is only on the web for now and is listed in `mobile/PARITY.md`. Not tested on a phone.

**Platforms:** both for the friends card and block dates; web for the rest (mobile gap recorded in mobile/PARITY.md)
