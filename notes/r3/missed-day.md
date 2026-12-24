# PAUSED 24 Dec 12:12 UTC: read this first

**Done:** all code, tests and docs, committed and pushed (`5943b4b4`); app runs for both kinds of split, offline finish, midnight, another day's workout, replacing a live workout, older server. **Not ready for a pull request yet.**

**Left, in this order**
1. **Older release's queue in the app.** Its own code reads and keeps the entry, but develop's app got a **409** when sending it. Probably my setup (the queue came from another copy of the database), **not proven**. The right test is ready: same server, older bundle swapped in while offline. If it still says 409, that is a real fault.
2. Build again: the last commit (one sentence in the sheet after midnight) is not in the build that was tested.
3. The web tests that use the changed modules, the sizes in light and dark, `wrap-check`, the logger bench.
4. The final PR text (not written yet), then the lines marked "not run" or "open" below.

**How to go on:** `cd /tmp/relay-review/missed-day; touch runs7.log; echo ALLDONE7 >> runs7.log; setsid nohup bash runs8.sh > runs8.log 2>&1 &` does 1, 2, sizes and `wrap-check` (about 25 minutes on a busy machine). Then `web.sh` for the web tests (47 files). Start and stop servers with `fresh.sh <port> [stop]`; it uses the recorded pid only. Servers and jobs are all stopped.

# A12 A missed day opens with its plan: builder's report (24 Dec)

Branch `feature/missed-day-plan`, on `origin/develop` 6b2d36a1, pushed, head `5943b4b4`. No pull request opened.

## What changed
- Tapping a missed day opens a sheet with **that day's exercises**, **Log Upper body** and **Empty**. It works for both kinds of split, from Home's week strip, Home's calendar and Training, and from **Add another workout** on a day that has a different workout.
- A workout started after its day has **no running clock**. The header says "Mon 21 Dec · Add time"; the tab says "Logging". Unless you add a time, it is saved with none: no "1 min", no 11:46 to 11:47.
- A time you type, and minutes of logged cardio, still count. So does the clock in the first six hours after midnight for the evening before.
- The server names which split day was missed (`missed_days[].step`, a new optional field), so two "Upper body" days of one split open with their own exercises.

## The rules (shared, no browser)
| Rule | Where |
| --- | --- |
| The clock counts unless the workout was started after its day; six hours of grace past midnight | `clockTimedWorkout`, `usesLiveClock` in `workoutResume.ts` |
| Clock times are saved only if the workout began on the day it is dated | `liveWorkoutTimes` |
| Unknown time is kept as unknown, never 0 or 1 | `checkWorkoutFinish` in `workoutFinish.ts` |
| In the phone's queue: one minute plus `durationUnknown`, turned back into "unknown" when read | `finishedWorkoutQueue.ts` |
| Which day was missed; what the sheet says and offers | `missedDayOn`, `missedDayNote`, `missedDayButtons` in `plannedDay.ts` |

One difference from the plan's wording. It says times are kept only when the workout belongs to the day it was started. A workout dated *later* than its start keeps its measured minutes, as before, because you really trained while the clock ran. An existing mobile test caught my first version dropping them (expected 240 minutes, got none). I narrowed the rule and left the test as it was.

## Proof in the running app (sample accounts, new copy of the data for each run)
| Case | Saved on the day | Today and this week |
| --- | --- | --- |
| **Before**, Mon 21 Dec logged on Thu 24 | empty logger, clock running; after adding one exercise: "Push workout", **1 min, 11:46 to 11:47** | week 1 to 2 workouts |
| Split that follows workouts, from Home | Upper body, 5 exercises, no time | today: nothing. Week 1 to 2 workouts, 12 to 27 sets. Two records, both dated 21 Dec. Streak 0, as before |
| Split by date, from Home's calendar | the *other* Upper body day's 5 exercises, no time | today: nothing. Week 1 to 2 workouts, 12 to 26 sets |
| Finished offline, from Training | queued, sent on reconnecting, no time | same as above |
| Resumed from the finish popup | still "Add time" | |
| ... then 45 min typed | 45 min, no clock times | popup says 45 min |
| Sat 28 Nov, which already had Legs A | second workout beside it; Legs A keeps 68 min, 07:15 to 08:23 | **this week, streak and records unchanged** |
| 00:20 for the evening before | clock runs, minutes kept, no clock times | today: nothing |
| A live workout is open (`sample-edge`) | asks "Cancel your current workout?" first, then opens the plan | |
| Server without `step` (1.4.2) | both kinds of split open a plan and save it without a time. Following workouts, three days are "Upper body" and the server doesn't say which, so it opens the type's last session instead of the split day | |
| Queue left by this release, read by 1.4.2's and develop's own code | kept through adding, removing, signing out and in; an empty duration would have been **dropped** | |
| Same queue opened in develop's app | **open**: got a 409 and kept the queue, not sent. See "Left" 1 | |

The finish popup shows "Time –".

## Checks
| Check | Result |
| --- | --- |
| Backend: the three split test files; ruff format and check | pass |
| `npm run build` (with `tsc -b`), eslint and prettier on changed files | pass |
| Web: 47 files that use the changed modules | **not run**. 7 files run singly while building, all pass |
| Mobile typecheck | pass |
| Mobile tests: home | 68 of 68 |
| Mobile tests: workout | 77 of 80 in the four files that had failed, 1 worker; the other 3 fail the same way on untouched develop under the same load (`savedWorkouts` 2, `swapMachine` 1) |
| Mobile tests: training, review, data | 86 of 86, 28 of 28, 25 of 25 |
| Sheet, logger header and tab at 25 sizes | **not run** |
| `wrap-check` on home, sessions and logger against the baseline | **not run** |
| Logger speed (tick, add set), base and mine in turns | **not run** |
| `merge-tree` with develop, A9 (`keep-unsaved-split`), #680 (`weekly-streak`) and the other review branches | no conflict. Three older branches conflict in `App.tsx` or elsewhere: `trash-icon-only-delete`, `workout-save-notes-button`, `lock-body-sex-inline-measurements` |

No `mobile/` source file and no expected value in a mobile test changed.

## Pictures (`media/missed-day/`)
1. `home-missed-day-tapped-before-` / `-after-390x844`: best pair.
2. `logger-missed-day-opened-before-` / `-after-390x844`: empty with a clock, then filled without one.
3. `finish-popup-before-` / `-after-390x844`: "1 min", then "–".
4. `calendar-missed-day-tapped-after-bydate-390x844`, `home-waiting-offline-after-360x780`, `logger-time-set-after-440x956`.

## Known gaps
- **Sync conflict when a live workout is replaced.** The new workout meets the old one's copy on the server and asks which to keep. The base does the same with the same steps, so I left it alone; it deserves its own fix. "Keep this device" gives the right result.
- Friends still see you as training while you log a missed day, as before.
- The native app does not have the sheet yet and still shows a running clock there. It saves no made-up time, through the shared rules. Recorded in `mobile/PARITY.md`.
- Workouts already saved as one minute stay as they are.

## A mistake of mine to know about
At 10:32 I stopped my own browser with `pkill -f "node drive.mjs 837"`. That pattern also matches port 8372, and it almost certainly ended the `weigh-in` builder's "pounds" check (`parts.log` says "Terminated" at that moment). They ran it again and it passed (`batch.log`), so nothing seems lost. The rule was to stop by pid only; since then I have.

## What a reviewer should attack
- The six-hour limit in `clockTimedWorkout`, and a phone that changes time zone during a workout.
- `storedFinishedWorkout` / `restoredFinishedWorkout`: any path that writes the queue without them.
- `missedDayStep` with a server that sends no `step`, after a skipped day.
- "Resume" on an old workout from the popup: the clock must not add to it.
