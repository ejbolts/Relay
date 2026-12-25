# Review: split counts a day in order (E6), 34594a5c. Verdict: MERGE AFTER FIXES

Scripts and pictures: /tmp/relay-review/rev-split-day/. Diff read against a merge of d46f9617 and a48be051.

## What the rule should do, written before reading the builder's report
All sessions of a day tick off the days of the split they fit: Upper + run on Upper, Cardio, Lower = both done, Lower next, whatever was typed first,
with or without times. A day just done is not named again. Nobody's Up next moves on release day, or only to the right one.

## Must fix
1. **The reported fault stays when the split holds the pair twice.** Upper, Cardio, Lower, Rest, Upper, Cardio, Lower, day 1: Upper 17:00, run from the
   cardio form. In the app on 8411 at 390, clock 4 Jan: "Up next: Cardio day, Last: Mon 4 Jan" (walk-twice-on.png); server next_step 5, half a round on.
   Cause: `first.index in first.done & last.done` (backend/app/training_split.py:153, frontend/src/trainingSplit.ts:140) compares places in the split,
   not workout types. "Lift, then run" in 21 usual splits, next day cardio (25 places): names Cardio again old 21, branch 6, right 15.
   Fix, tried on both sides: does a day in `done` have the same types as `steps[first.index]`? Names Cardio again 0, right 21, no lifting day more passed
   over; the 61 server and 62 web tests stay green. Add this split to splitFollowCases.json.
2. **Setting the true time moves Up next back.** Run without a time, Upper 17:00: Lower. Then the run gets 07:00 in Edit, which the release line
   directly above ("set its start time in Edit") advises: Up next goes from Lower back to Cardio (edit.mjs, in the app; the parent stays on Cardio, so the
   step back is new). Breaks "never goes back". Fix below, or say it openly.
3. **Two sessions without a time are not solved, the PR text says they are** ("The same for a workout typed in for another day"). Run typed in first, then
   Upper, both without a time: Lower, then Cardio (api.py; same as the parent). True only if the other session has a time. Correct the text or fix it.
   One rule does 1, 2 and 3: count as today; if that names a type done that day, take the shortest order of the day's sessions that is shorter than
   today's, first those that name no type done that day (`anyo2.py`). Right in 21 of 25 for each of the three ways of saving, names Cardio again 0. The 61
   server tests pass. Start-time edits that bring back a done day: 1,350 instead of 2,894 of 49,975 random days. Not built for the app.

## Should fix
4. **No test holds the condition.** `first.done`, `last.done` or the whole condition taken out: all 61 server and 62 web tests stay green. Without it a run
   on Upper of Upper, Lower, Cardio, Rest passes over Lower, so the condition matters. One case: that split, Upper 17:00 + run, next must stay Lower.
5. **The date need not depend on memory.** This branch has the pattern: `RECORD_RULE_KEY = "record_rule_since"` (backend/app/derived_data.py:42, 98, 117)
   stores in `server_settings` when the server first ran a rule. Do the same with the day after that start and send it as an additive field of
   `TrainingSplitRead`; the app uses it, a missing field means the old rule. No migration, one place instead of two. "From 4 January" can then go.
   Release metadata does not work: release.json's date is the day the version was prepared (23 Dec) and the server does not read it.
   Forgetting is mild. Model: 9 splits x 40 accounts, 85% follow Up next, a run after 35% of lifts, so all of them are the affected kind. Released
   7 days late: Up next changes for 6%, 5 of 6 from a type they had just done to the day after; about 0.3% jump. Missed days change for 7%.
   No date at all: Up next about the same (6 to 9%), but missed days in the calendar change for 34 to 38%. That is the real reason for a date.

## Optional
6. Four of the 25 places still skip half a round unseen (Upper, Lower, Rest, Upper, Lower, Cardio, Rest after the second Lower: rest at place 2, not 6). As before.
7. Adding a third session can shorten the way (110 of 25,884 combinations, mostly right: the three did a full turn). "Can't go back" holds against the old
   rule, not for every added session.
8. Release line: "without a start time" says little, the cardio form has no such field. Better: "a run you log after lifting also completes the cardio day."

## Tested and fine
- App = server: 35,199 own histories of several days around 4 January without skips (followSplit); Home without
  signal (upNextDone), skips included, 42,915 of 42,915.
- Before the date: 45,000 reads of 28-day histories with skips, next day, date and missed days identical to the parent. After it: 4% of steps differ.
- Old rule against new, single days (300,000 additions): the way is never longer. Counting the run first in Cardio, Upper, Lower stays right.
- In the app at 390, clock 4 January: the example online and offline ("Done today", then Lower), no new console errors. New app, old server: "Done
  today", then Cardio again after sending; ends with the server's update. Old app (develop), new server: not walked online (the server decides there).
- Run moved to the 3rd and back, run deleted: right. By date split: missed days unchanged. Every reader (Home, split read, routines, friends) goes
  through `split_read`, so they cannot disagree. A day is the phone's date on both sides; the branch changes nothing there.
- 961dfe4f: gives `calendar_missed_days` its two-part pairs back, because the logged sessions now have three parts. Right, and no test changed.
- Tests: date, "shorter", `timed`, rest and skip taken out: red each time. None weakened. Shared cases: 31, names fit.
- Speed, sample-heavy, 1,652 workouts from 2020: split_read 6.8 -> 11 ms. Home with a split from 2024: 6.6 to 9.8 ms on both, within the noise.

## Not checked
A real phone, the native screens, 360 and 440 (layout unchanged), a pinned friend's calendar in the app, imports through the file screen.
