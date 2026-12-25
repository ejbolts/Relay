# E1. Two sessions of one day stay in the order they were done

Branch `feature/same-day-order`, parent `feature/histories-read-once` (#728, contains #720). Folder /home/user/wt/same-day-order.

## Fault, shown on the base (develop 6b2d36a1, port 8412, sample-regular, a test lift, 11 days with a morning and an evening session)
| Read | Days in order, base | With the change (8411) |
| --- | --- | --- |
| Progress chart, and per machine | 3 of 11 (random ids) | 11 of 11 |
| Sessions, snapshot, calendar day | 10 of 11 (a morning typed in later is wrong) | 11 of 11 |
| Feed | 8 of 9 | 9 of 9 |
| Exercise list, latest estimate | 13.9 (the morning's) | 17.7 (the evening's) |
| Exercise page | "13.9 kg, -8.6%" | "17.7 kg, +39.4%" |
| Weight suggested in a new workout | 11 kg | 14 kg |
Script: /tmp/relay-review/same-day-order/scenario.py <port>. Records are the same on both.

## The rule, and why this one
Sort the day by (created_at, id). Sessions with a start time are then sorted by start time among the places the timed ones hold. A session without one keeps the place it was saved in.
- A save moment (UTC) can't be compared with another session's start (the member's clock): the server doesn't know the member's time zone.
- "Untimed always first/last" would break ordinary days that are right today (a run from the cardio form in the morning, a lift in the evening, or the reverse).
- "By start if both have one, else by save" compared pair by pair can go in a circle (a before b before c before a). This rule can't.
- It only trades places within one member's one day. So offset paging still holds each session exactly once, and a day with at most one timed session doesn't change.
Server: backend/app/workout_order.py. Web: frontend/src/workoutOrder.ts. Both run frontend/src/workoutOrderCases.json (7 cases, every permutation), as #720 does.
The place of a session without a time depends on the whole day. A read of part of a day (one lift, one machine, a filtered profile list) therefore looks at the whole day when it holds both kinds (`some_oldest_first`, `in_order`). My first version didn't; the existing long-way check of the exercise list (test_exercise_list_answers.py) found it. That check sorted a day by id, so it now follows the rule, and its random histories have start times.

## Server, changed
exercise_progress and machine_points; exercise_library_progress; workouts_between (Sessions, snapshot); summary_workouts (calendar, day lists); machine_photo_workouts; last_used_machine_photos; exercise_history_baselines `latest`; profile calendar, profile's workouts (offset pages), feed (offset pages), latest_workouts and friend_feed_data (newest session per friend).
Pages: SQL still pages by date, created_at, id on the index; `in_order` then reads the days of that page (0.6 ms, index on user and date) and fills the places.

## Web, changed
workoutSets.latestExerciseSets and exerciseHistory.recentExerciseHistory ("last time"), progressChart (it re-sorted a day by id: the server's fix alone would not have shown), workoutHistory, App (save and reload of one workout), workoutCache (a copy saved by an older server), WorkoutBrowser (previous/next), workoutTypeSwap, trainingSummary.sessionTemplateFor, setupGuideSteps, finishSummary (keeps the list's order), pendingWorkoutPreview (a waiting workout comes first in its day, as the server lists it).

## Looked at and left
- Records, borders, badges, border_impact, workoutPr.historyStates: earned in saved order. Not touched.
- personal_records list, recentRecords: a day's records are sorted by type and value; the order can't be seen.
- exercise page's "All time PR" labels come from the stored records. In block and machine views the chart's dots are "best so far in this view", worked out from the points: they now follow the order done.
- training_split.logged_split_workouts: has its own order (date, start, saved). Changing it could move a running split by itself.
- weekly review, muscle totals, charted_lifts, lift_comparison, earlier_rotation: totals or dates only.
- Cardio lists (server and cardioLibrary.newestFirst): date and saved. The read has no start time, and #727 and the cardio editor branch change those lines. **Same fault, open.**
- CSV import: sessions of one file and day are created in order of a hash (tracker_csv.py:985). Hevy and Strong files have times, but workout_app_csv.py:189 keeps only the date. **Open, its own small task.**
- historyWindow.withWorkout: #703 rewrites it, so I put it in order in App.tsx. After #703, its `withRestOfDays` should use `newestFirst` too.
- The feed prints the time a session was saved (`loggedTime`), so a morning typed in at 21:00 stands below the evening's 19:00.

## Records, borders and badges are identical
rewards.py rebuilds the records of all 17 sample accounts with the parent's code and with mine, and compares the records table, both reward tables, /personal-records, /profile/borders, /badges, /collection, /collection/progress and the bests of the older history:
- Sample data as it is: 3,190 records, no difference.
- 1,747 days turned into two sessions of the same kind, saved the other way round: 3,115 records, no difference. Only `latest` differs, as intended.
The second run found a real fault in my first version: of two equal bests on one day, the older history named the other set. `keep_best` now keeps the one saved first; there is a test.

## Checks
- New: backend/tests/test_workout_order.py (18 tests), frontend/src/workoutOrder.test.ts (13), one case in pendingWorkoutPreview.test.ts. On the parent's code with the helpers copied in: the 8 server tests of that time and 6 web tests fail.
- Server: 80 + 870 related tests in 51 files; the 4 that failed are the list check above, and pass now. Then 164 again on the final code. ruff format and check. select_checks tests.
- Web: 2,811 of 2,814 related tests in 257 files. The other three hit their limits at load 15: `AppExerciseSwap` "asks every time" passes alone (9.8 s, parent 10.0 s), `WorkoutReactionPeople` passes in the second run, `WorkoutReactionControl` "glides the real layout box" passes 4 of 4 on both when run alone (my claim that the parent fails was wrong). tsc, eslint, Prettier, build.
- Mobile: typecheck, 293 Jest tests in 21 suites. No source file in mobile/ changed.
- Merge check at 9a7b3db6: clean against every open branch, also editing-cardio-shows-cardio (e3361903). Two old branches (lock-body-sex, trash-icon) conflict with the parent as well.
- App at 360, 390 and 440, no console errors. No layout changed, so no wrap check.
- Speed: the review's medians are better than mine: older history 430 / 434.5 ms, exercise page 87 / 90.8, list 64.7 / 66.3, calendar all years 135.6 / 141.8, the others about the same.

## For a reviewer
- `keep_best` and the rearranged rows in exercise_history_baselines: the fiddliest part.
- `in_order` with offsets where two sessions of a day fall on two pages, and with a filter.
- workoutCache sorts a saved copy; other saved answers (the exercise page) keep the old order until the account's data or the app's version changes.
- Not checked: a real phone, and the native app's screens.

## After the review (head 9a7b3db6)
- **Typed in for another day (must-fix 1):** shown first in the app at 390 (typed.mjs): yesterday's evening got start 09:08 and the 11:00 morning was "last time". `liveWorkoutTimes` now gives no times when finish minus duration falls on another day than the workout's date. After: start none, duration kept, the evening is last; a session logged today keeps 09:16 to 09:17. Tests fail without it (workoutFinish, workoutResume).
- **#724 had already changed the same lines the same way.** My own version conflicted with six branches, so I took #724's exact lines. Merged with #724, the tests of both sides pass (49).
- **Who else reads the times:** the editor (empty fields, the duration can be typed), the order, Dawn Patrol and Night Shift, the split's order. Not the exports, cardio, feed, share card or friends' live status.
- **Rewards:** nothing stored changes. New from now on, and the same with #724 alone: no count for Dawn Patrol or Night Shift for a session typed in for another day, for one started at 00:10 and dated the evening before, and for one started at 23:00 but paused so long that its duration begins after midnight. The last one really was late. A fix that uses the timer's start is in same-day-order/paused-past-midnight.patch; it belongs in #724.
- **Sessions already stored:** left. The server has the save moment in UTC and no time zone, so a false start can't be told for certain. The text says so.
- **Split, unchanged on purpose:** a session without a start time counts first. Worse for: morning live, evening typed in the next day after the morning's hour. Better for the reverse. #724 alone does the same.
- **Friend's calendar day:** test added; it fails with the new order taken out of `shared_consistency`.
- Release note, pull request text (Hevy/Strong, the web test) corrected.
- Run on 9a7b3db6: server 58 passed (exit 0); web 1,937 of 1,938 related (exit 1: `AppExerciseSwap` "asks every time" at its 30 s limit, passes alone in 7.5 s, exit 0); Jest 253 in 29 suites (exit 0); mobile typecheck, tsc, eslint, Prettier, ruff, build 0. No screen changed, so no new pictures.
