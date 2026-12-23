# Features and engagement: what I propose to build

Round 2, category C. Base `6b2d36a1`. Frontend paths are under `frontend/src/`, backend paths under `backend/app/`. The reward system itself is described in `c-rewards-design.md`; changes 1, 2, 3, 5, 6 and 11 deliver it.

**The aim:** make what Relay already does feel seen. Fourteen changes, no new tab, no new Home card, no points. Strongest first.

| # | Change | Who feels it, how often | Size | Risk |
| --- | --- | --- | --- | --- |
| 1 | A streak that counts weeks | Everyone, every opening | M | Low |
| 2 | Rewards that allow rest, illness and travel | Everyone who collects them | M | Medium |
| 3 | No reward is lost when you close the popup | Most in their first weeks, and after imports | S | Low |
| 4 | A finish popup that says what you achieved | Everyone, after every workout | M | Low |
| 5 | Your next reward, and a kinder first look | Everyone on the profile; new people most | M | Low |
| 6 | Autumn and seven new levels | Members past their first year | M | Low |
| 7 | A first workout that works | New people; new exercises; high-rep exercises | M | Low |
| 8 | One number for one thing | Everyone, every workout and now and then | S | Low |
| 9 | The exercise list says when it shows one block | Everyone who starts a block | S | Low |
| 10 | Repeat a past workout | Anyone without a fixed split | S | Low |
| 11 | A warning before an edit costs a reward | Rare, but it hurts | M | Medium |
| 12 | A weekly review that is fair to lighter weeks | Everyone, weekly | S | Low |
| 13 | Search past sessions | Members with a long history | M | Low |
| 14 | A quiet word when you reach your weight goal | Goal setters, rarely | S | Low |

**Measuring.** Whether these bring people back can't be measured here: there is no live data. I say for each what can be checked, and I do not claim a retention figure. Numbers from other apps are quoted as theirs.

---

## 1. A streak that counts weeks

**What you notice.** Home's week card and your profile say "9-week streak" instead of a day streak that a rest day wipes out. A week off pauses it.

**Evidence.** `c-rewards` section 6 and `c-inventory` gap 2: the streak counts calendar days, so Monday, Wednesday, Friday never gets past 1. I ran both rules on the sample accounts: 3 of 15 people who train see a streak today, and 15 of 15 would. `c-peers`: Hevy, Strava, Fitbod, Peloton and Zwift count weeks; in one study, a broken streak made people less likely to go on.

**Rule.** A week counts with at least one workout or cardio session. One or two empty weeks pause it, a third ends it. This week never breaks it. Late logging mends it. Reasons for "once" and not "your plan" are in the design, part C.

**Plan.**
- New pure `backend/app/week_streak.py` (tried version: `/tmp/relay-review/c-proposer/week_streak.py`). `tracker.py dashboard()` (~4075) and `sharing.py shared_consistency()` (~1078) send an added optional `week_streak {weeks, best, weeks_off}`. `current_streak` stays for installed apps.
- `types.ts`; new shared `weekStreak.ts` for the words and for counting a workout still waiting to send (`pendingWorkoutPreview.ts:386`).
- `homeStats.ts weekSummary` returns the counts and the streak as two parts. `WeekCard.tsx` shows them on two short lines.
- `ConsistencyCard.tsx`: "Streak · 9 weeks"; when none is open "Best streak · 9 weeks"; nothing for a new person. Used by Home's calendar and the profile (`SharedProfiles.tsx:1186`).

**Copy.** "9-week streak", from 2 weeks. No other words, no flame, no "keep it alive".

**Wrapping.** Today "2 workouts · 1 cardio · 5-day streak" already breaks at 320, 360 and 390 px, and pushes "This week" onto two lines. I tried the two-line version in the running app at 320, 390 and 440 px, even with "104-week streak": the title stays on one line and the header is 31 px instead of 38.

**Judge by.** Unit tests for the rule, including holiday, illness, late logging and Sunday week start. Screens at the core sizes.
**Can go wrong.** Someone proud of a long day streak (`sample-heavy`: 29 days) sees another number, 270 weeks. Say so in the release notes.
**Cost.** Server: no new query on Home, one small date read on a profile. Screen: none.
**Leaves out.** A manual "I'm away" switch: the pause covers it. Native keeps days until ported, with a line in `mobile/PARITY.md`.

## 2. Rewards that allow rest, illness and travel

**What you notice.** Three borders stop asking for every single day. Weekly ones survive two weeks off. Seasons can be finished with a holiday in the middle. Nobody loses one.

**Evidence.** `c-rewards` section 6 (7, 30 and 100 days without a miss) and section 5 (nobody in five simulated years earned Seven Straight; 3 of 20 seasons for someone training three times a week). Owner's requirement.

**Plan.** Design parts A, B and F. `profile_borders.py`: `LOG_WINDOWS`, `streak_runs(..., off)`, `MONTHS_OFF`, new season targets. `awardPace.ts`: never "Train all 9 days left"; when more than five days in seven would be needed, a grey "Back next year". `ProfileBorderPicker.tsx` and its styles only for that grey.

**Copy.** "Log a workout, cardio or weigh-in on 7 days within any three weeks." "Train on 12 Mondays, missing no more than two in a row." Renames: Seven Strong, Monday Club.

**Judge by.** Every rule is wider than before. I checked 3,000 random histories, 17 sample accounts and 8 five-year simulations: 0 rewards lost, 0 dates later. The PR needs a test per border with an old-rule holder who keeps border, date and worn state, and must name the changed borders.
**Expected.** Alone, it cuts the longest wait for the man who lifts three times a week from 423 to 201 days.
**Can go wrong.** At least 11 existing tests state the old wording or numbers. They must be restated, not loosened.
**Cost.** Server: none measurable (19 ms before and after on the heavy account). Screen: none.
**Leaves out.** Rarity changes, and making anything stricter.

## 3. No reward is lost when you close the popup

**What you notice.** Closing the first of five rewards no longer throws away the other four. The rarest popup stops stuttering.

**Evidence.** `c-rewards` section 7: `sample-edge` had 11 awards in 5 popups; after X on the second, none came back. All are marked seen as the first appears (`UnlockSpotlight.tsx:310-316`). The Mythic popup ran at 30-35 frames a second because of one effect (`unlockSpotlight.css:430-441`), 60 without it.

**Plan.**
- Shared `profileUnlocks.ts`: each celebration carries its own `seen` keys (itself and its "Also unlocked" levels), plus one list for the ones beyond five. `queue.seen` stays for native.
- `UnlockSpotlight.tsx`: mark each as it is shown. App closed: the rest return next time. X with some left: mark them seen and show a toast.
- `mark_seen` already works per key, so there is no server change.
- `ProfileBorderPicker.tsx` and `ProfileBadgeCollection.tsx`: a "New" chip on anything unlocked in the last 7 days, from the date already sent.
- Aurora: fade and move a ready-blurred picture instead of turning a 60 px blur and its hue on every frame.

**Copy.** Toast "4 more rewards in your Collection", action "Open". One left: "1 more reward in your Collection".

**Judge by.** Tests: close at step 2, reload at step 2, finish all. Frame rate on the same machine, before and after; expect 50-60.
**Can go wrong.** `App.tsx` passes the opener; the toast must not cover the finish popup.
**Depends on.** When popups may open, and what phone Back does while one is open, belong to the experience proposer (`a-workflows` F9, F15). If Back starts closing this popup, it must take the same path as X.
**Cost.** One tiny extra save per reward shown.
**Leaves out.** Sharing a reward, and vibration (backlog).

## 4. A finish popup that says what you achieved

**What you notice.** Instead of "All time Relative strength PR · 1.60× BW · at 83.3 kg BW" you read what you lifted and what you beat. Your first workout, and your first one back after a break, are greeted.

**Evidence.** `c-inventory` section 3: the PR line has no weight, reps or improvement; the first workout and a return after a break are silent; and lifting your heaviest ever while gaining weight earns nothing at all. `c-peers`: rewarding a return after a missed workout gave 27% more gym visits in a study of 61,293 members.

**Plan.** Worked out on the device; no server work.
- `finishSummary.ts`: add optional `moment` (first workout, or 14 or more days since the last) and `lifts` (top set now, top set last time). Older stored summaries still load.
- `recordLabels.ts`: a new `finishRecordLine()`, taking the set from the saved workout by `set_id`. `completionRecordDetail` stays for native and other screens.
- "Heaviest yet": compare the top set with `best_weight_kg`, which the logger already holds (`types.ts:649`, `:663`). `WorkoutLoggerScreen.tsx` passes it on save. It has an arrow and not a trophy, and does not count as a record, so the body-weight decision is untouched.
- `FinishedWorkoutPopup.tsx`: one moment line at most, then up to four lift lines, then "and 2 more".

**Copy.**
| When | Line |
| --- | --- |
| Record, more weight or reps | **Bench Press** · 102.5 kg × 5 · last time 100 kg × 5 |
| Record at a lower body weight only | **Bench Press** · 100 kg × 5 · best for your body weight |
| No record, heaviest ever | **Bench Press** · 107.5 kg × 5 · heaviest yet |
| First workout | Your first workout. Next time you'll see these weights to beat. |
| Back after a break | Welcome back. Your first workout in 3 weeks. |

**Wrapping.** Values joined to their units; the line may break only at a "·".
**Judge by.** Unit tests per row, and the popup at 320-440 px with long names and pounds (`sample-edge`).
**Can go wrong.** "Your first workout" must never greet a member whose history failed to load. Say it only when the dashboard has loaded and its `history.total_workouts` was 0 before this save (the performance proposer owns false "empty account" states). "Last time" comes from history loaded on the device. If the last session is older than that, leave the part out rather than guess. Machine-adjusted weights: skip "heaviest yet" when normalising is on.
**Cost.** Screen: no longer than today for one record.
**Leaves out.** Changing what a record is: see "Your decision".

## 5. Your next reward, and a kinder first look

**What you notice.** The profile says "Collection · 25" and "Next: Regular, 43 / 50 workouts". The finish popup says "2 rewards unlocked", or that one next reward. A new person meets First Steps, not a red "Out of reach".

**Evidence.** `c-rewards` section 4: the entry is four empty shapes and a button, the same for 34 borders as for none; a new person's first sight is "0/12 days, Out of reach"; 33 borders wait silently for the sex setting, which hid an award already earned; earned borders show no progress to the next level. `c-peers`: a started bar was completed by 34% against 19%.

**Plan.**
- New shared `nextReward.ts` (design part E): only rewards for turning up, never a heavier max. It reads the kept Collection copy, so it needs no endpoint.
- `ProfileBadgeRow.tsx`, `ProfileIdentity.tsx`: count on the button; one line and a thin bar under the row, own profile only, tap opens the Collection there. Show pinned badges and one empty slot instead of four, which frees the room for the count at 320 px (with four it ran to the card's edge in my trial).
- `ProfileBorderPicker.tsx`: with nothing earned, start on First Steps; under an earned level, "Next: Bench Club III · 95 / 100 kg".
- `FinishedWorkoutPopup.tsx`: compare the copy from before with the one read after the save. Unlocked: "2 rewards unlocked". Otherwise the next reward if at least half way, or First Steps. One line, never both. Offline: nothing.
- Strength standard: one step row in the finish popup, only in the first three workouts, only with strength sets and no answer yet. It opens the existing choice and confirmation (`ProfileIdentity.tsx`).

**Copy.** Row: "**Choose your strength standard** · Bench Club and other strength rewards need it." In the Collection: "Choose a strength standard to unlock". The dialog says plainly: "This sets your sex on your profile. You can't change it later."

**Judge by.** Unit tests for the choice (I tried it on four accounts: `sample-regular` gets Regular 43 / 50, not a bench max). Screens for new, regular and heavy.
**Can go wrong.** The line arrives after the save, so the sheet grows. Bring it in with the records, once. Show First Steps only when the Collection has really loaded and is empty.
**Cost.** Server: no added read, but it relies on the one Collection read after a save. If category B drops or merges that read, use whatever single award read remains.
**Depends on.** Popup spacing, look and closing motion belong to the experience proposer; this and change 4 only change what the popup says.
**Leaves out.** Any reward card on Home, and tips about rewards.

## 6. Autumn and seven new levels

**What you notice.** A new season from 1 March, and levels beyond 250 workouts, 1,000 tonnes and one year.

**Evidence.** `c-rewards` section 5: waits of 294 and 423 days, one award in years 4 and 5. No season from 1 February to 1 May.

**Plan.** Design parts A and D. `profile_borders.py`: one `Event`, seven `BORDERS` lines on existing measures. `profileBorderShapes.tsx`: eight lines, five small emblems, "VI". `CollectionTiers.tsx` and `profileBorders.css`: six level buttons on one line at 320 px, which also fixes today's lone "V" (`c-rewards` section 8). `ProfileBorderPicker.tsx`: count "38 collected" instead of "38 of 92", since that total falls when a season ends; seasons say "Season", not "Common".

**Judge by.** The pacing table: longest wait 423 to 105 days with change 2. I drew all the art and it can be reviewed by eye (`/tmp/relay-review/c-proposer/art.png`).
**Can go wrong.** People past a level get it quietly, because only the last 30 days are celebrated. Say so in the release notes.
**Cost.** Server: no new pass. Screen: no new tiles except the season's.
**Must ship** before 1 March 2027 to be useful in its first year.
**Leaves out.** More levels for record-based rewards, which losing weight can earn, and awards for cyclists beyond the new season and levels. (The simulated cyclist still goes from 18 to 42 in five years.)

## 7. A first workout that works

**What you notice.** Someone new logs three sets, and they count, and the rest timer runs between them. The app stops asking "Add high rep set?" about your calf raises every session.

**Evidence.** `c-inventory` gap 5: a beginner's three sets were all warm-ups and the workout saved with no sets and no volume. `a-workflows` F6: Settings says Rest timer "On" beside Default rest "None", so ticking a set starts nothing and nothing explains it. `c-inventory` gap 7: any set over 20 reps asks, every workout; a 60-second plank does too (gap 6).

**Plan.** Three small commits, so each can be judged alone.
- *Sets.* `workoutSets.ts`: a new `createAddedSet()` for Add set: after a lone default warm-up on an exercise never logged before, the next set is a working set. `createWorkoutSet` and its copy rule stay as they are. `WarmupOnlyFinishDialog.tsx`, `WorkoutLoggerScreen.tsx:2556`: a third choice that changes those sets to working sets and finishes.
- *Rest.* `accounts.py create_user`: a new account is saved with a default rest of 1:30, unless it already has one from claimed older data. Only new accounts: someone who has "None" today keeps it, because we can't tell a choice from an unset value. Reads stay the same, so web and native both follow. `DefaultRestSetting.tsx`: while None is chosen, one line says what that does. The rest still shows dim, as a suggestion, and is changed on the set as today.
- *High reps.* `setEntryConfirmation.ts`: a new optional `usualReps`, the most reps in the last session or this one. Ask only above 20 **and** above 1.5 times that. The very high weight question is unchanged.

**Copy.** Dialog title "No working sets". Text "These are marked as warm-ups, so they won't count towards volume or records." Buttons, stacked: "Count as working sets", "Keep working out", "Finish as warm-ups". Under Default rest: "With None, the timer only starts after sets that have their own rest."

**Judge by.** Repeat the beginner run on a new account: 0 sets saved today, 2 of 3 after, or all 3 with one tap; the timer starts on the first tick. Unit tests for the three rules; a server test that a new account reads 90 and an older one still reads None.
**Can go wrong.** Someone who wants two warm-ups on a new exercise changes one set type. 1:30 is my judgement, a middle value among the choices offered, not a researched one. `test_muscle_set_goal.py:74` states that a new account starts unset and must state the new default instead.
**Depends on.** The experience proposer's fix for top set and back-off weights (`a-workflows` F2) also edits `workoutSets.ts`, in another function. Build one after the other.
**Touches** shared modules, so native gets the sets and high-rep rules but not the dialog button: parity line.
**Leaves out.** A timer for holds (new data; backlog), and different rests for warm-ups.

## 8. One number for one thing

**What you notice.** The same workouts, sets and minutes read the same on every screen.

**Evidence.** `c-inventory` section 1 and gaps 8 and 9: Home "1 workout" and Training "3 workouts logged"; the same session 17 sets on Home and 12 on Social; the logger says 2 sets where the finish popup, feed and history say 1, which looks like a lost set (`a-visual` 8, `a-workflows` F18); Zone 2 "–" on Training and 23 in the review; a block headed "23 Nov - 20 Dec" that counts three later workouts; a tour that names a "Find" control that is gone.

**Plan.**
- `HistoryScreen.tsx:309`, `:519`: "1 workout · 2 cardio logged", from the two counts already sent.
- `WorkoutLoggerScreen.tsx:1746`, `:2242`, `:2628`: count working sets in the header, and in the finish question, using the same `isCompletedWorkingSet` as `trainingSummary.ts`; warm-ups are named, not added in. The Finish check itself still looks at every set.
- `friendFeedData.ts:76`: `friendSession` counts with `strengthSets`, like `feedStats`.
- `CardioScreen.tsx:349`: show the minutes even before zones are set up, and keep "Set zones".
- `tracker.py block_stats` and `training_block_summary` (~2765, ~2807): once the planned end has passed, count to that day. The block's own records still run to the next block.
- `appGuideSteps.ts:47`: "Open Friends to search for people and answer requests."

**Copy.** Finish question: "1 of 17 working sets ticked", then in smaller text "1 warm-up ticked. Unticked sets won't count." Each half only when it is true.

**Judge by.** One test per pair: same data, same number.
**Can go wrong.** A finished block's numbers drop for people who trained on after it. That is the fix.
The header's Sets no longer goes up when a warm-up is ticked; the tick itself still answers the tap.
**Cost.** None.
**Leaves out.** kg against tonnes (`a-visual` 9) and the shared green of ticked and unticked sets (F18): the experience proposer's.

## 9. The exercise list says when it shows one block

**What you notice.** After you start a block, Exercises no longer claims you have "Not trained" your deadlift. It says "Not in this block", and one tap shows everything.

**Evidence.** `a-workflows` F7: starting a block quietly limits the list to that block. Two exercises done five days earlier read "Not trained" and "—". The filter only shows inside the options popup.

**Plan.**
- `ExerciseLibraryList.tsx:205`: the words depend on the scope already known there (`blocks.block`).
- Same file: while a block is chosen, a pressed chip comes first in the scrolling row of muscle chips. Tapping it calls the existing `blocks.select('all')`. The options button also gets its active mark, as it does for equipment.
- `ProgressScreen.tsx`: "Best est. 1RM" says "in this block" when it is, since the all-time figure sits beside it.
- The filter itself stays on by default: it is what blocks are for, and `HistoryScreen.tsx:493` already says "0 sessions in" the block. No server work.

**Copy.** Row "Not in this block". Chip "This block", or "Past block". Its spoken label: "Showing [block name] only. Show all time."
**Wrapping.** Inside the scrolling row the chip can't squeeze the others at 320 px. Not tried on screen.
**Judge by.** Tests for the three states: all time, block with training, block without. Screens on the first day of a block.
**Can go wrong.** Tapping it changes the scope for the exercise page too, because they share it. That is right, but check it.
**Depends on.** The experience proposer's wrapping fix edits the same rows (names and dates break at 360 and 390 px). Build that first. Native shows the same words (`ExercisesSection.tsx:484`): parity line.

## 10. Repeat a past workout

**What you notice.** "Repeat" on any past session starts a new one with the same exercises and last weights.

**Evidence.** `c-inventory` gap 3: native has it; the web does not; the shared code is there (`trainingSummary.ts:446`).

**Plan.** `HistoryWorkoutCard.tsx`: a "Repeat" button when the session can't be resumed and no workout is live. `HistoryScreen.tsx` passes it through; `App.tsx` calls the existing `startWorkout(localDate(), false, template, category, type)`. No server work.

**Wrapping.** Tried in the running app: at 390 and 440 px four buttons fit on one line; at 320 px they make two even rows, where today "Delete" sits alone on the second.
**Judge by.** Tests: exercises in order, weights filled in, nothing ticked. Three taps from Training.
**Can go wrong.** A workout name such as "Leg day" is not carried over; pass it if the start allows. Sets come from the last time each exercise was done, set by set, not from the repeated day: that is what native does, and it is usually what you want.
**Depends on.** Nothing. The fault that flattens top set and back-off weights (`a-workflows` F2) is in planned days, a path this does not use. If the experience proposer moves the card's buttons up (F19), Repeat moves with them.

## 11. A warning before an edit costs a reward

**What you notice.** Correcting a typo that would take away a border asks first, as deleting already does. So does deleting a weigh-in.

**Evidence.** `c-rewards` section 7: correcting 145 kg to 90 kg took three borders, one Mythic, without a word. Deleting one weigh-in took a border off the profile.

**Plan.**
- Edit and weigh-in delete accept an optional `check_awards=true`. The server makes the change inside its transaction, compares what is stored as earned with what still holds, and if something would go, undoes it and answers 409 `awards_at_stake` with the list. The app shows the dialog and sends again with `confirm_awards=true`. Nothing is saved until then. Older apps don't send it and work as now.
- `tracker.py` (`replace_workout` ~3710, weigh-in delete ~1263), `border_impact.py` for the comparison, `api.ts`, `BorderLossDialog.tsx` with its own title and buttons, `App.tsx saveWorkout`, `BodyCompositionScreen.tsx`.

**Copy.** "Save these changes?", "You'll lose this border.", buttons "Keep editing" and "Save anyway". Weigh-in: "Delete this check-in?", "Keep check-in", "Delete check-in".

**Judge by.** Repeat the 145 to 90 kg case. Test that a refused save leaves the workout exactly as it was.
**Can go wrong.** The save must not commit half way: `sync_badges` has `commit=False`, but `sync_unlock_dates` commits and must not be used here. The code must be told apart from the "changed elsewhere" 409.
**Cost.** One award read on edits, inside the write. On the heavy account that is about a third of a second of processor time while other writes wait (`b-server` finding on the write lock). Agree with category B first; if that is too much, check only when a cheap look at stored dates shows this workout unlocked something.
**Depends on.** The experience proposer's fix for editing cardio, which opens a strength workout today (`a-workflows` F11). If that gets its own form, that save needs the same check, so build it first.
**Leaves out.** Awards lost by changing an exercise merge or an import undo.

## 12. A weekly review that is fair to lighter weeks

**What you notice.** Doing less is grey, not red. A deload week says it was lighter on purpose. Your weekly streak is in the header.

**Evidence.** `c-inventory` section 4: red "−2 workouts, −37 sets, −10.5 t"; the review never reads a block's deload mark.

**Plan.** `weeklyReviewDisplay.ts reviewDelta`: a new "more is good, less is neutral" kind, used for workouts, sets, volume, cardio and zones. `weeklyReview.ts` and `WeeklyReviewSummary.tsx`: a deload line from the blocks already on the device. After change 1, "9-week streak" beside the dates.

**Copy.** "Deload week. Lighter on purpose."
**Judge by.** Unit tests, and the `sample-regular` review before and after.
**Can go wrong.** Little; green stays for increases. **Cost.** None.
**Leaves out.** Opening the review from more places. Its opening over other screens (`a-visual` 10, `a-workflows` F9) is the experience proposer's; neither needs the other.

## 13. Search past sessions

**What you notice.** A search button on Training finds sessions by name, exercise or a word in your notes.

**Evidence.** `c-inventory` gap 4 and `a-nav` 38: no text search; five sessions a page, 135 pages for `sample-heavy`.

**Plan.** New `GET /api/workouts/search?q=&limit=20` in its own `workout_search.py`: own sessions only, from two letters, newest first, with id, date, name and the matching words. New `SessionSearch.tsx` opened from the header in `HistoryScreen.tsx`; a result opens through the existing `requestSavedWorkout`. Offline it says it needs a connection.

**Copy.** Field "Search sessions, exercises and notes". Nothing found: "No sessions match “incline”."
**Judge by.** Tests that `%` and `_` are read as text and that another account's notes never appear. Time on `sample-heavy`; I expect well under 100 ms and have not measured it.
**Cost.** Server: one read per search after a short typing pause. Screen: one icon.
**Leaves out.** Searching friends' sessions.

## 14. A quiet word when you reach your weight goal

**What you notice.** The check-in that reaches your goal says so, and offers to set a range to stay in.

**Evidence.** `c-inventory` section 3: today the message is "Check-in saved".

**Plan.** `bodyMeasurementHistory.ts`: a new `weightGoalJustReached(goal, before, after)` on the existing rule. The toasts in `TodayScreen.tsx:1479` and `BodyCompositionScreen.tsx` use it.
**Copy.** "Goal reached: 81.3 kg", action "Set a range".
**On purpose:** no confetti, no badge, nothing about speed. A body weight never earns a reward.
**Judge by.** Tests: loss, gain, already reached, maintenance range. **Cost.** None.
**Depends on.** A question about unlikely weigh-ins (`a-workflows` F13: 38.1 kg after 83.3 kg is accepted). Without it, a typing slip would announce a goal reached. If that fix is not built, show this only when the change since the last weigh-in is under 5%.

---

## Building in parallel

| Lane | In this order | Mainly touches |
| --- | --- | --- |
| A | 2, then 6 | `profile_borders.py`, `awardPace.ts`, `profileBorderShapes.tsx`, `CollectionTiers.tsx` |
| B | 1, then 12 | `tracker.py dashboard()`, `sharing.py`, `homeStats.ts`, `WeekCard.tsx`, `ConsistencyCard.tsx`, then the weekly review files |
| C | 3, then 11 | `UnlockSpotlight.tsx`, `profileUnlocks.ts`, then `tracker.py` saves and `BorderLossDialog.tsx` |
| D | 4, then 5 | `finishSummary.ts`, `recordLabels.ts`, `FinishedWorkoutPopup.tsx`, then `ProfileBadgeRow.tsx`, `ProfileIdentity.tsx` |
| E | 7, then 8, then 10, then 13 | `workoutSets.ts`, `setEntryConfirmation.ts`, `WorkoutLoggerScreen.tsx`, `accounts.py`, then `HistoryScreen.tsx`, `HistoryWorkoutCard.tsx` |
| F | 9 | `ExerciseLibraryList.tsx`, `ProgressScreen.tsx` |
| G | 14 | `TodayScreen.tsx` toast, `BodyCompositionScreen.tsx` |

Also 5 after 2, so the profile never offers a target that is about to change.

**Shared spots between these lanes**
- `ProfileBorderPicker.tsx`: 2 (grey note), 3 (New chip), 5 (first look), 6 (count). Merge in the order 2, 3, 5, 6.
- `App.tsx`: 3, 4, 5, 10 and 11, each a few lines in different places.
- `WorkoutLoggerScreen.tsx`: 4 (one value passed on save), 7 and 8.
- `TodayScreen.tsx`: 1 and 14. `BodyCompositionScreen.tsx`: 11 and 14. `types.ts`: added lines only.
- `tracker.py`: 1, 8 and 11, in different functions.
- `frontend/release.json` and `docs/RELEASE-NOTES.md`: all share pending 1.5.0; let one person reconcile them.

**Where mine meet the other two proposals.** Their files were not written when I finished, so this comes from the Round 1 reports and the split of ownership.

| Mine | Theirs | Order |
| --- | --- | --- |
| 7, 8 | Experience: superset, remove exercise, back-off weights, set row (F1, F2, F4, F8), in `WorkoutLoggerScreen.tsx` and `workoutSets.ts` | Theirs first: they protect data |
| 7 (rest default) | The rebuilt create-account flow, if it changes `accounts.py create_user` | Theirs first; mine adds one saved setting |
| 9 | Experience: wrapping in the exercise list | Theirs first |
| 11 | Experience: cardio editing (F11) | Theirs first |
| 14 | Experience: unlikely weigh-ins (F13) | Theirs first |
| 3, 4, 5 | Experience: popup look, closing motion, Back | Any order; both check the popup together |
| 1 | Experience: Home header wrapping | Change 1 already fixes the week card's header, so leave that one to me |
| 1, 5, 11 | Performance: dashboard, award reads after a save, write lock | Agree on 11 first; 5 uses whatever single award read remains |
| 4, 5 | Performance: false "empty account" | Any order, given the checks above |

**If only five can be built:** 1, 2, 3, 4, 5. **If there is room for small ones:** 8, 9 and 10 are cheap and safe.

## Your decision, not in the list

**Records against body weight.** A person who gains weight and lifts more gets no record, and one who loses weight gets one for lifting less (`c-inventory` gap 1). I change nothing. I recommend counting a record when the estimated one-rep max itself is the best ever **or** the body-weight one is: no one would lose a record, and gaining strength would always be seen. It touches stored records, the feed and several rewards, so it deserves its own discussion. "Heaviest yet" in change 4 is the small additive help until then.

## Leave out

| Idea | Why |
| --- | --- |
| Push alerts for a planned day, a friend's record or a comment | Can't be verified here. The best next step for coming back when the app is closed, so first in the backlog |
| Vibration on unlock | Not offered to web apps on iPhone; needs a real device |
| Manual pause for illness or travel | Weeks that pause by themselves cover it with no control to find |
| Lighter suggested weights after a break or in a deload | Useful, but it changes training advice; needs its own rule and care |
| Points, daily quests, leaderboards, "earned by 4%" | Pay for opening the app, or expose members on a small server |
| Tiles for seasons you missed | Fear of missing out, and clutter |
| Year in review | Good in December 2027; too late to matter now |
| A weekly goal shared with a friend | New feature with privacy choices; not before the basics |
| Timer and seconds for planks and hangs | New kind of set through the whole app and native |
| A training days goal per week | A second number beside the streak; the plan already says it |
| 1RM table, reps in reserve, left and right sides, progress photos | New features; the owner asked to improve what exists |
| Changing the first-run screens | The welcome banner was retired on purpose (`FEATURE-DECISIONS`). Change 5 improves the first look instead |
| Exercise names, pictures and credits | Belong to the other chat's PR #676 |

## What I ran and what I did not

- **Ran:** the pacing simulator before and after on eight people; the changed rules on 17 sample accounts and 3,000 random histories; the six border test files (11 of 75 tests fail on the sketch, all stating old numbers or words); the weekly rule on the samples; timing of the borders read; the new art; trial layouts for changes 1, 5 and 10 in the running app at 320 to 440 px.
- **Not run:** changes 3, 4, 7, 8, 9 and 11 to 14 are plans checked against the code only. Native was not run; anything about it is a suggestion, not tested on Android or iOS.
