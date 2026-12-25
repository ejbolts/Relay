**Merge #728, #739 and #746 first.** This branch contains their commits. No migration, and nothing new in what the server sends.

## What changed and why

Your split is Upper, Cardio, Lower and follows your workouts. You lift Upper at 17:00 and enter a run from the cardio form the same evening. Up next still says **Cardio day**, although you have just done it.

A run from the cardio form has no start time, and the split counted such a session first in its day. So it took the run before Upper, passed over Upper to reach Cardio, and Upper then led it round the whole split to Cardio again.

- **The run still counts first, with one exception.** If that brings the split round to a day that the same workouts do either way, and counting the run last is the shorter way, it counts last. Upper and the run now do both days, and Up next is Lower.
- **The same for a workout typed in for another day.** Since #746 it has no start time either.
- **Cardio, Upper, Lower keeps working.** There the run counts first, as before, and both days are done. Always counting the run after Upper would send this split back to Upper.
- **Server and app agree.** Home without signal uses the same rule and the same list of cases, now 31.
- **It starts on 4 January 2027.** Days before it count as they always did. Without a date, a split that has moved on since could jump over a day you haven't done when this release is installed.

**Before merging:** if the release goes out after 4 January, move that date to the release day or later. It is one line in `backend/app/training_split.py` and one in `frontend/src/trainingSplit.ts`, and the cases name it too.

## Before and after

| Upper at 17:00, then a run: before | After |
| --- | --- |
| {{img:/tmp/relay-review/media/split-day-order/home-before-390x844.png|Before at 390 pixels: Up next says Cardio day, with today's run listed as the last one}} | {{img:/tmp/relay-review/media/split-day-order/home-after-390x844.png|After at 390 pixels: Up next says Lower body day}} |

| The run entered without signal, after |
| --- |
| {{img:/tmp/relay-review/media/split-day-order/home-no-signal-390x844.png|After at 390 pixels without signal: Done today, Cardio day, your next workout shows once this syncs}} |

"Before" is `develop`. The phone's clock was set to 4 January 2027.

<details><summary>At 360 and 440 pixels</summary>

| | Before | After |
| --- | --- | --- |
| 360 | {{img:/tmp/relay-review/media/split-day-order/home-before-360x780.png|Before at 360 pixels}} | {{img:/tmp/relay-review/media/split-day-order/home-after-360x780.png|After at 360 pixels}} |
| 440 | {{img:/tmp/relay-review/media/split-day-order/home-before-440x956.png|Before at 440 pixels}} | {{img:/tmp/relay-review/media/split-day-order/home-after-440x956.png|After at 440 pixels}} |

</details>

## How it was checked

- **Up next never goes back:** 100,000 random days, old server code against new, with mixed days, rest days and types outside the split. In 97,447 the answer is the same. In the other 2,553 the old answer was a day already done that day, and the new one comes after it, without passing over more days.
- **Days before 4 January:** about a million days in random histories, with skips. Next day and missed days are identical.
- **App and server agree:** in 93,759 random histories, and for Home without signal in 40,000 cases.
- **Sample accounts:** none changes.
- **In the running app at 390 pixels:** the example with and without signal, and once more on 3 January, where nothing changes. No console errors.
- **Tests:** 11 new shared cases, checked on both sides; without the change five fail on the server and four in the app. Related tests pass: 94 for the server, 2,087 for the web and 153 for the native app, both typechecks and the build.

**To try it:** set the date of your phone and the server to 4 January or later. Save a split Upper, Cardio, Lower that follows your workouts. Log Upper, then add a run in Training > Exercises > Cardio > + > Log cardio session.

## Risks

- A session without a start time is still a guess. If you do another day's workout out of order and run on the same day, the split can still count the run first.
- An app that hasn't been refreshed says Cardio day is still to do while it has no signal. It corrects itself once the run is sent.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ the native app gets Up next from the server and uses the same shared file without signal, so it follows without a change of its own.

Platforms: both

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01E9xbzb9pEeMXiruaH5hW1y
