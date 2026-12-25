**Merge #728 first.** This branch contains its commits (and those of #720). No migration, and no change to what the server sends besides the order. Planned as {{plan:E1|E1 in the review's change list}}.

## What changed and why

With two sessions of a lift on one day, "latest" could be the morning's. The exercise page sorted the sessions of a day by their ids, which are random. The lists went by the moment a session was saved, so a morning session typed in that evening came out as the last one.

- **One rule for a day:** the session that started first comes first. A session without a start time, such as a run from the cardio form, keeps the place it was saved in.
- **Used wherever you can see the order:** the chart, change and sessions on the exercise page, the exercise list, "last time" in the logger, Sessions, the calendar, the previous and next arrows, the last machine used, the feed, friends' profiles and a friend's latest session.
- **The same on both sides:** the server and the web app each have the rule in one file, and both are tested with the same cases.
- **Records, borders and badges don't change.** They are still earned in the order sessions were saved.

**Why not the start time alone:** many sessions have none. Relay doesn't know the time zone of the phone that saved a session, so the time it was saved can't be compared with another session's start. Putting sessions without a time first or last would mix up days that are right today.

## Before and after

Ten days with a morning and an evening session, and one day where the morning's was typed in after the evening's. The evening is always the stronger one.

| The exercise page, before | After |
| --- | --- |
| {{img:/tmp/relay-review/media/same-day-order/exercise-before-390x844.png|Before at 390 pixels: the latest session is the morning's, 13.9 kg and minus 8.6%, and the line jumps up and down at random}} | {{img:/tmp/relay-review/media/same-day-order/exercise-after-390x844.png|After at 390 pixels: the latest session is the evening's, 17.7 kg and plus 39.4%, and each day goes from morning to evening}} |

| "Last time" in a new workout, before | After |
| --- | --- |
| {{img:/tmp/relay-review/media/same-day-order/last-time-before-390x844.png|Before at 390 pixels: 11 kg for 8, the morning's set}} | {{img:/tmp/relay-review/media/same-day-order/last-time-after-390x844.png|After at 390 pixels: 14 kg for 8, the evening's set}} |

"Before" is `develop`. The set rows look different in the second pair because of another change that this branch contains (bigger controls).

<details><summary>Both at 360 and 440 pixels</summary>

| | Before | After |
| --- | --- | --- |
| 360 | {{img:/tmp/relay-review/media/same-day-order/exercise-before-360x780.png|Before at 360 pixels}} | {{img:/tmp/relay-review/media/same-day-order/exercise-after-360x780.png|After at 360 pixels}} |
| 440 | {{img:/tmp/relay-review/media/same-day-order/exercise-before-440x956.png|Before at 440 pixels}} | {{img:/tmp/relay-review/media/same-day-order/exercise-after-440x956.png|After at 440 pixels}} |
| 360 | {{img:/tmp/relay-review/media/same-day-order/last-time-before-360x780.png|Last time before at 360 pixels}} | {{img:/tmp/relay-review/media/same-day-order/last-time-after-360x780.png|Last time after at 360 pixels}} |
| 440 | {{img:/tmp/relay-review/media/same-day-order/last-time-before-440x956.png|Last time before at 440 pixels}} | {{img:/tmp/relay-review/media/same-day-order/last-time-after-440x956.png|Last time after at 440 pixels}} |

</details>

## How it was checked

| 11 days with two sessions of a lift, in the running app | Days in order, before | After |
| --- | --- | --- |
| Chart on the exercise page | 3 | 11 |
| Sessions and calendar | 10 | 11 |
| Feed (9 days loaded) | 8 | 9 |

- **Records, borders and badges:** rebuilt and compared for all 17 sample accounts, before and after. No difference in 3,190 records, and none after giving the accounts 1,747 days with two sessions saved the other way round.
- **Pages:** the feed and a profile's sessions hold every session once, at page sizes of 1 to 4 and with a filter.
- **New tests:** 17 for the server and 13 for the web, seven of them the same shared cases in every possible order. Without the change they fail.
- **Related tests:** about 950 for the server and 2,814 for the web. Three of the web tests ran into their time limit on a busy machine: two pass on a second run, and one fails without this change too. Also 293 for the native app, both typechecks and the build.
- **Speed:** with 1,652 sessions, the older history takes 427 ms instead of 406 ms, and the calendar over all years 115 ms instead of 106 ms. The other lists are within about 2 ms.
- Pictures at 360, 390 and 440 pixels, without console errors.

**To try it:** save an evening session with a start time, then one for that morning with the same exercise. Open the exercise: the last point and the first row are the evening's, and a new workout suggests its sets.

## Risks

- A session without a start time stays where it was saved. If you type it in later, it still counts as the later one.
- If a morning session is typed in after an evening record, the record stays with the session that was saved first.
- The feed shows when a session was saved, so a morning session saved at 21:00 can stand below an evening one saved at 19:00.
- Two lists keep the old order: cardio sessions of one day (the server doesn't send their start time), and sessions of one day inside one CSV file, which have no times.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ the native app gets the order from the server and from the shared files, so it follows without a change of its own. A copy it saved before keeps its order until the next change to the account's data.

Platforms: both

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01E9xbzb9pEeMXiruaH5hW1y
