# D6 Cleared cardio numbers stay cleared (feature/cleared-cardio-stays)

**READY for review.** Head e2b7278a. Contains D7 (and so D5), only so that the release lines don't conflict; merge D5, D7, D6. D6's own files:
`backend/app/tracker.py` (one helper, one call), `backend/tests/test_cleared_cardio.py`, one reference paragraph, one release line.

**Rule:** calories and heart rate emptied in a workout are gone from its cardio session and every total, and the other way round. A number that only the
session has is never touched by a workout save.

**Cause.** After each save the session is worked out from the finished sets. When no set had calories or heart rate, the session's old number was kept.
That is right for an imported session total, which the sets never had, and wrong for a number somebody just emptied.
**Fix.** Before a save replaces the sets, a number that the saved finished sets had is taken off the session (`clear_emptied_cardio_metrics`). The sync then
adds up what is left, as always.

| Case | Result |
| --- | --- |
| Emptied in the workout | gone from session, week, Home, Cardio, exercise page |
| One of two sets emptied, deleted or not finished | session has what is left |
| Emptied on the Cardio session | sets empty too, and stays so after the next workout save (worked before) |
| Workout still open on another device with the old number | refused as out of date, as before |
| Imported session total, sets empty | stays through edits and updates, until cleared on the session |
| Same workout: one exercise emptied, the other with an imported total | only the first changes |
| App that doesn't send the fields | nothing is cleared |
| Watts, METs, elevation | not in the workout, never touched |

## Accounts that already have the fault: not changed, on purpose
I built a clean-up and took it out again. A number left behind by the fault looks exactly like one that an app never sent to the workout, so the clean-up
could have deleted real numbers. Members can clear a leftover with **Edit metrics** on the session; it then stays cleared (tested).
(Correction to an earlier note: import records are part of backups. That was not the reason.)

## Same mistake elsewhere
Looked at every value the sync writes: distance, speed, steps, incline and notes have no fallback. Resumed workouts and auto-save use the same save, so they
are covered. New workouts and imports have no older session to fall back to.

## Checks
| Check | Result |
| --- | --- |
| `test_cleared_cardio.py` (new, 10 cases) | pass, also on the merged head; 6 fail on develop, the other 4 protect what must stay |
| `test_workout_auto_save.py` | pass |
| cardio_energy, cardio_zones, cardio_estimates, cardio_csv | pass |
| performance_optimizations (query counts) | pass |
| ruff, prettier | clean |
| Running app, sample-regular: log 3,000 kcal and 240 bpm, empty both in the workout | develop: session keeps 3,000 and 240, week 3,218 kcal. Branch: both empty, week 218 kcal |
| Conflicts with every open feature branch | none new (also none with `cardio-without-signal` and `merge-stays-editable`, which change the same sync) |

Not checked: the native app on a device. No layout changed, so 390x844 only.
Pictures: `media/cleared-cardio/training-session-cleared-{before,after}-390x844.png` (the exercise page after emptying both numbers in the workout).

## What a reviewer should attack
- An app that sends the field for some sets and not for others: one set that sends it is enough to count as sent.
- An imported total where the member adds calories to a set and empties them again: the total was already replaced by the set's number at the first save
  (as before), so it is empty afterwards, not back to the import.
- The query for the sessions: one small extra one per save of a workout with cardio, none for other workouts.

## PR text
Merge after the pull requests for D5 and D7 (it contains both branches). Planned as D6 in the review's change list.

### What changed and why
If you typed 3,000 kcal by mistake and emptied the field in the workout, the workout was right but Cardio, Home and your week still counted 3,000 kcal.
The same happened with heart rate, which also decides the session's zone.

- **Calories and heart rate you clear in a workout are now gone from the cardio session and every total.** With several sets, the session has what is left.
- Clearing them on the cardio session still clears them in the workout, as before.
- **Totals that came with an import stay**, because the workout never had them. They go when you clear them on the session.

### How it was checked
- Tests for clearing in the workout and on the session, one of several sets, imported totals, two exercises, an older editor on another device, apps that
  don't send the fields, and the rebuild after an update.
- In the running app with sample data: before, the week still showed 3,218 kcal after clearing; now 218.

**To try it:** log a run with calories, finish it, edit the workout and empty the calories. Then open the run's page in Training > Exercises.

### Risks
Low. Nothing stored changes by itself. A number that was left behind before this update stays until you clear it with **Edit metrics**, because it can't be
told apart from a real one.

### Android and iOS
_Suggestion, not tested on Android/iOS._ Nothing to do: the app sends empty fields the same way, and the server does the rest.

Platforms: both
