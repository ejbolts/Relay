**Merge #727 first.** This branch contains its commits. #724, #716 and #712 touch the same screens: they merge without a conflict, and the closest tests pass with all of them together. Web only. Planned as {{plan:D10|D10 in the review's change list}}.

## What changed and why

Without a connection, Home kept saying "Up next" with a Start button for the workout you had just finished. Share and Resume workout were grey, without a reason.

- **Home shows the day as done:** "Done today", the day's name and one button, **Start another workout**. One line says when the next workout appears. The Start menu leaves out Up next.
- **After closing the app:** it stays that way without signal, also after midnight ("Done yesterday"). Once the workout has synced, the next day of your split appears.
- **The reason in the pop-up:** "You can share or resume it once it has synced." It shows only without a connection.
- **Not by mistake:** a discarded or refused workout, a workout of another type and one added to an earlier day don't mark the day as done.

**This also changes something with signal.** On a split by date, the day stays the same until midnight. Home used to offer it again after you had done it. Now it stays "Done today".

**Why Home doesn't name the next day itself:** the server works that out, with rest days, skipped days and changes from other devices. A second copy of those rules on the phone could name the wrong day.

## Before and after

| Home after finishing without signal, before | After |
| --- | --- |
| {{img:/tmp/relay-review/media/home-moves-on/home-before-390x844.png|Before at 390 pixels: Up next still offers the finished upper body day, with Start workout}} | {{img:/tmp/relay-review/media/home-moves-on/home-after-390x844.png|After at 390 pixels: Done today, Upper body day, and one button, Start another workout}} |

| The pop-up, before | After |
| --- | --- |
| {{img:/tmp/relay-review/media/home-moves-on/finish-popup-before-390x844.png|Before at 390 pixels: Share and Resume workout are grey without a reason}} | {{img:/tmp/relay-review/media/home-moves-on/finish-popup-after-390x844.png|After at 390 pixels: a line under the grey buttons says they work once the workout has synced}} |

## How it was checked

In the running app with the sample accounts, with the connection cut between the phone and the server:

| Case | Home says |
| --- | --- |
| Finished without signal, also after closing and opening the app | Done today |
| Signal back, a rest day is next | Rest day |
| Opened at 00:20 the next day, still without signal | Done yesterday |
| Discarded without signal | Up next, as before |
| Refused by the server | Up next, with the review card |
| Only cardio logged, a lifting day is next | Up next |
| First of two workouts waits without signal | Done today, and the second one starts from there |
| Split by date, finished without signal and after syncing | Done today, until midnight. Before, it offered the same day again |

- **New tests:** five for Home and the pop-up. The three that show the change fail on the old code. The rule has 12 more, with days that have several types and an answer from the server that got lost.
- 349 related web tests in 16 files, the typecheck, eslint, Prettier and the build.
- A trial merge with #724, #716, #712 and #720: no conflict, and the closest tests (38) and the typecheck pass.
- Pictures at 360, 390 and 440 pixels, and Home in dark at 390. The pop-up at 16 widths from 320 to 440: the new line fits on one line from 340. The workout's name in the title takes two lines up to 340; this change doesn't touch the title.

**To try it:** start the workout on Home, switch on flight mode and finish it. Home says "Done today". Switch flight mode off, and the next day of your split appears.

## Risks

- On a day with several types, a split that follows your workouts counts one of them as enough, as the server does. A split by date needs all of them.
- A workout finished on another device shows only once this one has a connection.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ the rule is in a shared file (`upNextDone.ts`). The native app doesn't use it yet, so its Up next still offers the finished workout. This is recorded in `mobile/PARITY.md`.

Platforms: web (mobile gap recorded in mobile/PARITY.md)
