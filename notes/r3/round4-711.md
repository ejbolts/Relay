# Round 4, case 1: #711 `feature/cleared-cardio-stays`

**Real.** Head before e2b7278a, fix 3859843b (pushed, GitHub checks passed). Files: `backend/app/tracker.py`, `backend/tests/test_cleared_cardio.py`, one
reference paragraph, PR text `/tmp/relay-review/pr/cleared-cardio.md`. Release note unchanged (nothing people see changes).

**Cause.** The helper collected the fields sent anywhere in the save and used them for every exercise. It also looked at the exercise's old place only.
**Change.** `remember_cardio_sets` notes before the save which sets each cardio session came from; `clear_emptied_cardio_metrics` now runs after the exercises
have been placed and compares each session with its own exercise only. So it uses #718's pairing (`move_cardio_sessions`) without knowing it.
- Fields sent for that exercise: emptied ones go. Not sent: kept. Sent for some of its sets only: the other sets keep their own number.

**Is null always "emptied"?** Yes, for every released app. 1.0.0 to 1.4.2 and the native app (same `workoutFinish.ts`) load both numbers into every set and
send both for every set; null is what the field shows. Seen in the running app too. So no released app could hit the loss, only another client.

| Two exercises, first emptied, second sent without its numbers and 40 min | Second session |
| --- | --- |
| before (running app, API client) | 40 min, no kcal, no bpm |
| after | 40 min, 200 kcal, 120 bpm |

| Test run | Result |
| --- | --- |
| New tests on the reviewed head | 5 fail (review's case in both orders, one number each way, some sets only) |
| Merged with #718, reviewed head | 8 fail (3 of the 5 cases with the exercise twice as well) |
| With the fix: cleared_cardio, auto-save, cardio, merge, performance (query counts), derived data, extra reps, tracker | 245 pass, 5 skipped (exercise twice) |
| Merged with #718 | 111 pass, none skipped (with #718's own tests) |
| Preview bf6c1ef9 with both fixes merged in | 111 pass, and the 11 weigh-in tests |

**For the lead:** the five cases with an exercise twice are skipped on this branch (`app.repeated_exercises` is missing) and run once #718 is in. Drop the
`skipif` then.

**Left.** Same exercise twice, without notes, moved and changed in one save by a client that leaves the numbers out: #718 reads that as "same order".
**Brothers.** `preserve_unknown_workout_fields` works per exercise already. None other found.

The browser run used 390x844 and sample-regular. No new conflict with any branch in open-refs.txt. No image or layout change.
