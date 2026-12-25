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

## Server, changed
exercise_progress and machine_points; exercise_library_progress; workouts_between (Sessions, snapshot); summary_workouts (calendar, day lists); machine_photo_workouts; last_used_machine_photos; exercise_history_baselines `latest`; profile calendar, profile's workouts (offset pages), feed (offset pages), latest_workouts and friend_feed_data (newest session per friend).
Pages: SQL still pages by date, created_at, id on the index; `in_order` then reads the days of that page (0.8 ms, index on user and date) and fills the places.

## Web, changed
workoutSets.latestExerciseSets and exerciseHistory.recentExerciseHistory ("last time"), progressChart (it re-sorted a day by id: the server's fix alone would not have shown), workoutHistory, App (save and reload of one workout), workoutCache (a copy saved by an older server), WorkoutBrowser (previous/next), workoutTypeSwap, trainingSummary.sessionTemplateFor, setupGuideSteps, finishSummary (keeps the list's order), pendingWorkoutPreview (a waiting workout comes first in its day, as the server lists it).

## Looked at and left
- Records, borders, badges, border_impact, workoutPr.historyStates: earned in saved order. Not touched.
- personal_records list, recentRecords: a day's records are sorted by type and value; the order can't be seen.
- exercise page's "All time PR" labels come from the stored records. In block and machine views the chart's dots are "best so far in this view", worked out from the points: they now follow the order done.
- training_split.logged_split_workouts: has its own order (date, start, saved). Changing it could move a running split by itself.
- weekly review, muscle totals, charted_lifts, lift_comparison, earlier_rotation: totals or dates only.
- Cardio lists (server and cardioLibrary.newestFirst): date and saved. The read has no start time, and #727 and the cardio editor branch change those lines. **Same fault, open.**
- CSV import: sessions of one file and day are created in order of a hash (`sorted(grouped.items())`, tracker_csv.py). They have no start time, so their order stays arbitrary. **Open.**
- historyWindow.withWorkout: #703 rewrites it, so I put it in order in App.tsx. After #703, its `withRestOfDays` should use `newestFirst` too.
- The feed prints the time a session was saved (`loggedTime`), so a morning typed in at 21:00 stands below the evening's 19:00.

## Records, borders and badges are identical
rewards.py rebuilds the records of all 17 sample accounts with the parent's code and with mine, and compares the records table, both reward tables, /personal-records, /profile/borders, /badges, /collection, /collection/progress and the bests of the older history:
- Sample data as it is: 3,190 records, no difference.
- 1,747 days turned into two sessions of the same kind, saved the other way round: 3,115 records, no difference. Only `latest` differs, as intended.
The second run found a real fault in my first version: of two equal bests on one day, the older history named the other set. `keep_best` now keeps the one saved first; there is a test.
