**Merge #728, #739 and #746 first.** This branch contains their commits. No migration. The split's answer gains one optional field.

## What changed and why

Your split is Upper, Cardio, Lower and follows your workouts. You lift Upper at 17:00 and enter a run from the cardio form the same evening. Up next still says **Cardio day**, although you have just done it.

A run from the cardio form has no start time, and the split counts such a session first in its day. So it took the run before Upper, passed over Upper to reach Cardio, and Upper then led it round the whole split to Cardio again. A run at 07:00 entered with its time did the same.

- **One rule.** The split counts the day by start time, as before. Only if it would then name a day like one you have just done does it try your sessions of that day in another order. It takes the order that goes the fewest days on, and first of all one that names a day still to do. Up next is now Lower.
- **Setting the run's real time afterwards** (07:00) leaves Up next on Lower.
- **Two sessions without a start time,** or a split with the same days twice, work too.
- **Cardio, Upper, Lower keeps working,** and so does Upper, Lower, Cardio: there a run after Upper leaves Lower as the next day.
- **Server and app agree.** Home without signal uses the same rule and the same list of cases, now 38.
- **Nothing changes for days before the update.** At its first start with this release the server stores the first day the rule holds for, one that hasn't begun in any time zone, so one or two days after the update. Without it, Up next and the missed days in the calendar could change for weeks you have already trained. The app gets that day with the split. If it is missing (an older server, or a page saved before the update), the app counts as before.

## Before and after

| Upper at 17:00, then a run: before | After |
| --- | --- |
| {{img:/tmp/relay-review/media/split-day-order/home-before-390x844.png|Before at 390 pixels: Up next says Cardio day, with today's run listed as the last one}} | {{img:/tmp/relay-review/media/split-day-order/home-after-390x844.png|After at 390 pixels: Up next says Lower body day}} |

| The run entered without signal, after |
| --- |
| {{img:/tmp/relay-review/media/split-day-order/home-no-signal-390x844.png|After at 390 pixels without signal: Done today, Cardio day, your next workout shows once this syncs}} |

"Before" is `develop`. The pictures are from the first version of this branch; the screen is the same with this one.

<details><summary>At 360 and 440 pixels</summary>

| | Before | After |
| --- | --- | --- |
| 360 | {{img:/tmp/relay-review/media/split-day-order/home-before-360x780.png|Before at 360 pixels}} | {{img:/tmp/relay-review/media/split-day-order/home-after-360x780.png|After at 360 pixels}} |
| 440 | {{img:/tmp/relay-review/media/split-day-order/home-before-440x956.png|Before at 440 pixels}} | {{img:/tmp/relay-review/media/split-day-order/home-after-440x956.png|After at 440 pixels}} |

</details>

## How it was checked

- **21 usual splits, each lifting day followed by a run (25 places):** before, Up next named Cardio again in 21. Now in none, and 21 are right, whether the run has no time, neither session has one, or the run gets 07:00.
- **100,000 random days,** old server code against new, checked against a second implementation: 96,047 count the same. The other 3,953 go fewer days on than before, never more.
- **Days before the first day:** about a million days in random histories, with skips. Next day and missed days are identical.
- **App and server agree:** in 93,759 random histories, with and without that first day, and for Home without signal in 40,000 cases.
- **Starts:** four processes starting at once on one database, and a restart weeks later, keep the same first day.
- **Speed:** reading the split of an account with 1,652 workouts takes 10.4 ms (6.8 ms before).
- **In the running app at 390 pixels:** the example with and without signal, then the run set to 07:00 in Edit: Up next stays on Lower. No console errors apart from the requests that failed while the signal was off.
- **Backup and new accounts:** a restored account goes by the day of the server it is on, and an account created later counts the same way. Each has a test.
- **Tests:** 18 new shared cases, checked on both sides. Taking out any one condition of the rule turns at least one red on both. Related tests pass: 148 for the server, 159 for the web and 68 for the native app, with both typechecks and the build.

**To try it:** two days after the server's first start with this branch, save a split Upper, Cardio, Lower that follows your workouts. Log Upper, then add a run in Training > Exercises > Cardio > + > Log cardio session. On a test server you can set `split_any_order_from` in `server_settings` to today instead.

## Risks

- **Four of the 25 places are still wrong,** as before. In Upper, Lower, Rest, Upper, Lower, Cardio, Rest, a run after the second Lower leaves the split half a round off.
- **Up next can still go back** when you add or change sessions of a day. It does so less often than before: changing start times brought back a day already done in 1,350 of 49,975 random days, against 2,894.
- **A day with more than four workouts** counts by start time only.
- An app that hasn't been refreshed says Cardio day is still to do while it has no signal. It corrects itself once the run is sent.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ the native app gets Up next from the server and uses the same shared file without signal, so it follows without a change of its own.

Platforms: both
