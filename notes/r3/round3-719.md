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
