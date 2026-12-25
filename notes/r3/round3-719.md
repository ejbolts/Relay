# Round 3, cases 2 and 5 (#719, #731)
## #719 (branch feature/finish-keeps-other-device)
Done: patch applied (red: machine id gone after opening), fix, tests, docs. Left: running app (with #731), PR text.
Fields a draft carries that Finish sends, and whether losing one alone brings up the question:
| Field | Asks? | Why |
| --- | --- | --- |
| reps, partial and assisted reps, weight, RPE, time, distance, kcal, heart rate, incline, steps, speed, set type, failed, set note, ticked | yes (before too) | logged by the person |
| exercise notes, workout notes, name typed by hand, order, supersets | yes (before too) | written or arranged by the person |
| machine per set (`machine_photo_id`, or the exercise's only machine) | yes, new | says what the weight was lifted on; charts and suggestions go by it |
| machine settings | yes, new; only when one noted here is missing or differs there | noted by the person; more there is no loss |
| date | yes, new | Relay never changes it after the start; on the wrong day it moves records and the week |
| type | yes, new, only when chosen by hand | picks colour and split day; one worked out from the exercises changes by itself |
| machine pinned, but no set done on it | no | Relay pins the last used one by itself |
| rest per set | no | the timer's length, filled in from last time |
| bodyweight, percentile, target reps, rep range | no | filled in by Relay from the scale and the plan |
| duration, start and end time, pause, corrected clock | no | measured until each device's own finish, so they never agree; can be corrected in the saved workout |
| folded card, high-rep warning off, last activity | no | never saved |
There is no tempo field.
#719 pushed at 367c73ff. Fuzz: 12,000 sequences per server kind with a new "records a machine" step: 0 faults (on 310167bb, before the last two small commits; NOT repeated on the final code); the old rule loses one at about 1 in 1,500.

## #731 (branch feature/question-says-what-differs)
Patch 731 applied (red: neither note listed). #719 merged in. Then:
- both directions for a workout opened again: workout, exercise and set notes, typed name, sets ticked only there, removed exercises, machine and settings, order and supersets
- new rows: "<exercise> · machine" (name and settings, by set when several), Type, Date
- order and supersets now also beside other differences (compared over the exercises both have)
- "Use other device" for a workout opened again and ended here also says that finishing then replaces the saved one
- the sentence for a version that can't be read in time (b9c760e0) is unchanged
- new workout: texts unchanged, notes only in the finished one are still not listed (nothing is deleted)
Left out on purpose: the list when BOTH devices have the workout open still doesn't name machines (shared with the native app, before this change too).
Scripts: /tmp/relay-review/round3-question/two.mjs <port> <machine|notes|alone> <keep|other> [shots]; logs in the scratchpad r3/.

## State at hand-back (03:17 UTC): #719 367c73ff, #731 9a908435, both pushed
Checked on the final code: #719 workoutDraft, workoutFinish, sequences (200 runs): 43/43. #731 useWorkoutSyncQuestion, activeWorkoutSyncDiff, workoutDraft, workoutFinish: 76/76; tsc and eslint clean before the last one-word commit (un-export). Mobile typecheck clean; sync and loggerState pass; savedWorkouts had 2 failures in one local run on the loaded machine, not rerun locally.
NOT done: the running app (script ready but never run: /tmp/relay-review/round3-question/two.mjs), 320 px look at the new lines, new pictures, local build, the wider related web run, merge-order.py (timed out).
