Can be merged on its own, in any order. Server only. Planned as [B11 in the review's change list](https://github.com/ejbolts/Relay/blob/2b5597e15d62be5412617f20ffafdbb00ec71751/docs/reviews/2026-12-24-app-review/CHANGES.md#b11-the-list-of-workouts-always-answers).

## What changed and why

The server reads a list of workouts with about ten queries: the workouts, their exercises, their sets and so on. When another device merged two exercises in between, a workout named an exercise that no longer existed and the whole answer failed. When a workout was saved again in between, it could come back empty.

**Such an answer now comes from one moment of the database.** This covers Home, the workout list, a single workout, personal records, the CSV export, muscle volume, an exercise's history, the border check before a delete, and friends' workouts, feed and timeline. Saves by others carry on meanwhile; nobody waits.

## Measurements

| | Before | After |
| --- | --- | --- |
| Failed answers when a merge, deletion or edit lands between two queries | Home: at 3 of 25 places | 0 of 504 tries |
| Opening the app, about 1,650 workouts | 427 ms | 448 ms |
| Opening the app, an ordinary account | 181 ms | 188 ms |

The times come from one run on a busy test machine. Home measured alone over 80 rounds was equal, so the few milliseconds are noise. This change is about reliability, not speed.

## How it was checked

- An independent reviewer found nothing to fix. They landed a save before every query of 12 reads (1,206 tries): no answer mixed old and new, and none was kept wrongly on the phone. A running server answered 1,104 reads during constant saves without a failure.
- The reads save nothing: no save in 801 of them over 17 sample accounts. 612 reads over 18 accounts gave the same answers as before.
- One existing test changed: it expected Home to read the settings once. It now expects twice, once for the version label and once for the answer.
- About 300 related server tests, and ruff.

**To try it:** `python -m pytest backend/tests/test_one_moment_reads.py` lands a merge before every query. Without the change it fails. By hand it cannot be tried, because the moment is milliseconds long.

## Risks

- A read that also saves must not use the new helper. The helper fails such a read on purpose, so that a test finds it.
- SQLite's log file can grow more while very long reads overlap without a pause: 33 MB instead of 12 in an extreme run. It is reused afterwards.

No pictures: nothing visible changes.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ the native app gets this from the server without an update. To check, open History on the phone while two exercises are merged on the web.

Platforms: both (server only)
