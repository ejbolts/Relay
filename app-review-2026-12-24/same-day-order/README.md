# Put two sessions on one day in the order they were done

Pictures for [#746](https://github.com/ejbolts/Relay/pull/746), with its full text.

**Merge #728 first.** This branch contains its commits (and those of #720). No migration, and no change to what the server sends besides the order. Planned as [E1 in the review's change list](https://github.com/ejbolts/Relay/blob/37abbc83a58750b0b68d71ffd026e2803b2353e7/docs/reviews/2026-12-24-app-review/CHANGES.md#e1-two-sessions-of-a-lift-on-one-day-stay-in-order).

## What changed and why

With two sessions of a lift on one day, "latest" could be the morning's. The exercise page sorted the sessions of a day by their ids, which are random. The lists went by the moment a session was saved, so a morning session typed in later stayed the last one, even after you gave it its start time.

- **One rule for a day:** the session that started first comes first. A session without a start time, such as a run from the cardio form, keeps the place it was saved in.
- **Used wherever you can see the order:** the chart, change and sessions on the exercise page, the exercise list, "last time" in the logger, Sessions, the calendar, the previous and next arrows, the last machine used, the feed, friends' profiles and a friend's latest session.
- **A session typed in for another day:** the live logger has a Date field but no start time, so it stored the time you were typing. Yesterday's evening typed in at 8:40 this morning would then come before yesterday's 10:00 session. It now saves its duration without a start and end time, and you can add them in Edit. A session that ran past midnight keeps its times. #724 has the same lines, so the two merge in any order.
- **The same on both sides:** the server and the web app each have the rule in one file, and both are tested with the same cases.
- **Records, borders and badges don't change.** They are still earned in the order sessions were saved.

**Why not the start time alone:** many sessions have none. Relay doesn't know the time zone of the phone that saved a session, so the time it was saved can't be compared with another session's start. Putting sessions without a time first or last would mix up days that are right today.

**Sessions already stored** with the time of typing keep it until someone edits them. Relay can't tell them apart for certain: it knows when a session was saved, but not in which time zone.

## Before and after

Ten days with a morning and an evening session, and one day where the morning's was typed in after the evening's. The evening is always the stronger one.

| The exercise page, before | After |
| --- | --- |
| <img width="250" alt="Before at 390 pixels: the latest session is the morning's, 13.9 kg and minus 8.6%, and the line jumps up and down at random" src="exercise-before-390x844.jpg"> | <img width="250" alt="After at 390 pixels: the latest session is the evening's, 17.7 kg and plus 39.4%, and each day goes from morning to evening" src="exercise-after-390x844.jpg"> |

| "Last time" in a new workout, before | After |
| --- | --- |
| <img width="250" alt="Before at 390 pixels: 11 kg for 8, the morning's set" src="last-time-before-390x844.jpg"> | <img width="250" alt="After at 390 pixels: 14 kg for 8, the evening's set" src="last-time-after-390x844.jpg"> |

"Before" is `develop`. The set rows look different in the second pair because of another change that this branch contains (bigger controls).

<details><summary>Both at 360 and 440 pixels</summary>

| | Before | After |
| --- | --- | --- |
| 360 | <img width="250" alt="Before at 360 pixels" src="exercise-before-360x780.jpg"> | <img width="250" alt="After at 360 pixels" src="exercise-after-360x780.jpg"> |
| 440 | <img width="250" alt="Before at 440 pixels" src="exercise-before-440x956.jpg"> | <img width="250" alt="After at 440 pixels" src="exercise-after-440x956.jpg"> |
| 360 | <img width="250" alt="Last time before at 360 pixels" src="last-time-before-360x780.jpg"> | <img width="250" alt="Last time after at 360 pixels" src="last-time-after-360x780.jpg"> |
| 440 | <img width="250" alt="Last time before at 440 pixels" src="last-time-before-440x956.jpg"> | <img width="250" alt="Last time after at 440 pixels" src="last-time-after-440x956.jpg"> |

</details>

## How it was checked

| 11 days with two sessions of a lift, in the running app | Days in order, before | After |
| --- | --- | --- |
| Chart on the exercise page | 3 | 11 |
| Sessions and calendar | 10 | 11 |
| Feed (9 days loaded) | 8 | 9 |

- **Records, borders and badges:** rebuilt and compared for all 17 sample accounts, before and after. No difference in 3,190 records, and none after giving the accounts 1,747 days with two sessions saved the other way round.
- **Pages:** the feed and a profile's sessions hold every session once, at page sizes of 1 to 4 and with a filter.
- **New tests:** 18 for the server and 16 for the web, seven of them the same shared cases in every possible order. Those for the new behaviour fail without the change.
- **Typed in for another day, in the running app at 390 pixels:** yesterday's evening, typed in this morning, is "last time" again. A session logged today keeps its times.
- **Related tests:** about 950 for the server and 2,814 for the web; after the last fix again 58 and 1,938. One web test ran into its time limit on the busy machine and passes on its own. Also 253 for the native app's workout screens, both typechecks and the build.
- **Speed:** with 1,652 sessions, the older history takes 435 ms instead of 430 ms, and the calendar over all years 142 ms instead of 136 ms. The other lists are within a few milliseconds.
- Pictures at 360, 390 and 440 pixels, without console errors.

**To try it:** log a session today, then a second one with the same exercise. Open the second one, tap Edit and give it a start and end time before the first one's. Open the exercise: the last point and the first row are the first one's, and a new workout suggests its sets.

## Risks

- A session without a start time stays where it was saved. If you type it in later, it still counts as the later one until you set its start time in Edit.
- The borders for early and late sessions (Dawn Patrol and Night Shift) go by the start time. Nothing stored changes, so nobody loses one. From now on a session typed in for another day counts for them only once it has a start time; before, the time of typing counted. The same goes for a session you started after midnight and date the evening before, and for one paused so long that the time you trained begins after midnight.
- A split that follows your workouts counts a session without a start time first in its day, as before. If you log the morning's session live and type the evening's in the next day, the split now counts the evening's first; until now that depended on the time of typing. A separate change is planned for that.
- If a morning session is typed in after an evening record, the record stays with the session that was saved first.
- The feed shows when a session was saved, so a morning session saved at 21:00 can stand below an evening one saved at 19:00.
- Two lists keep the old order: cardio sessions of one day (the server doesn't send their start time), and sessions of one day inside one CSV file. Hevy and Strong files do have times, but the import keeps only the date.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ the native app gets the order from the server and from the shared files, so it follows without a change of its own. A copy it saved before keeps its order until the next change to the account's data.

Platforms: both
