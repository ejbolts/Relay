# A split tries a day's sessions in another order when it would name a day just done

E6. Branch `feature/split-counts-day-in-order`, head 789a3794 (pushed), folder /home/user/wt/split-day-order. Made from E1 (#746, d46f9617) with #739 (a48be051) merged in. Text: "Merge #728, #739 and #746 first".

## Fault, shown on relay-base (develop 6b2d36a1)
| Split that follows workouts | After Upper | After a run from the cardio form, same day |
| --- | --- | --- |
| Upper, Cardio, Lower | Cardio | **Cardio** (should be Lower) |
| Cardio, Upper, Lower | Lower | Lower (right) |

## The rule (the reviewer's, on both sides)
Count the day as today. If that names a day with the same types as one done that day, try the day's sessions in every order. Of the orders that go fewer days on, take first those that name no type done that day, then the shortest. Above 4 sessions a day (24 orders): as today.
- Server `_do_day` in training_split.py, app `doDay` in trainingSplit.ts. `SplitWorkout.timed` is gone again; upNextDone.ts is as on #739.

## Its first day
- Server setting `split_any_order_from`, stored once by `start_any_order` at start-up (main.py), beside `refresh_derived_data`. No migration. "Insert unless there", so a restart or a second process keeps it.
- **The value is the first day no member is in yet** (`latest_day()` + 1, so two days after the UTC date of the start). The day after the server's own date would be a day already begun in Brisbane.
- **A new server does the same.** Simplest: no check for history, and its first day or two count as before.
- Sent as `any_order_from` on the split's answer (optional, null for By date). Missing (older server, dashboard saved before the update) = old rule. A saved split that has it uses it without signal. Sending it back in PUT changes nothing.
- `withSplitProgress` (splitEditing.ts) copies the split field by field, so it had to take the new one too.
- **For a preview:** set the key to today in the sample database, or the rule only shows two days later.

## Different from the reviewer's proposal
- Nothing in the result: 0 differences in 100,086 days against anyo2.py.
- Added: the limit of 4 sessions, and two more cases (a day still to do comes before a nearer one just done; more than four sessions).
- The app's tests now also replay every shared case from the start: `upNextDone` alone could not see point 4 fail.

## Review points
1 pair twice: case. 2 run set to 07:00: case, and in the app with Edit. 3 two without a time, run first: case. 4 Upper, Lower, Cardio, Rest: case, red on both sides without the condition. 5 above. 6 left as before (4 of 25). 7 and 8 texts.

## Proof (scripts in /tmp/relay-review/split-day-order/)
- reviewnumbers.py: names Cardio again 0; right 21 of 25 for each of the three ways of saving; lifting day passed over 2, as with the old rule; start-time edits 1,350 (2,894 with the old E6 rule, by the review).
- fuzz2.py: 100,000 single days, 96,047 the same, 3,953 fewer days on, checked with sim.py. 997,744 history days before the first day: next day and missed days identical. Without a first day: identical everywhere.
- app2.mjs: app = server in 93,759 of 93,759 histories, with and without the field, and 40,000 of 40,000 for Home without signal.
- red.sh: each of the four conditions taken out turns cases red on both sides.
- Four processes at once on one new database, then a restart weeks later: one day.
- Split read, 1,652 workouts: 6.8 ms on #746, 13.8 with 34594a5c, 10.4 now (9.8 before the first day). The review's 11 ms for 34594a5c was on another measure.
- walk.mjs and edit2.mjs at 390: Lower after the run, "Done today" without signal, Lower once sent, Lower after the edit.

## Checks at 789a3794 (no full suites)
- Server 146 passed, exit 0 (split, routines' split migration, order, derived data, record rule, sharing). Web 159 in 5 files, exit 0. Jest 68 in 2 suites, exit 0. tsc, eslint, Prettier, ruff, build, mobile typecheck: 0. The web build is from 9a6667c7; after it only one server file changed.
- Merge check: clean against every open branch; lock-body-sex and trash-icon conflict with #739 as well. Merged with #724: 66 server tests pass.

## Not checked
- A real phone; the native app's screens. The pictures are from 34594a5c (same screens, not taken again).
- 360 and 440 pixels not walked again.
