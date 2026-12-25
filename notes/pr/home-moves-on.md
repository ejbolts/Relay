**Merge #727 first.** This branch contains its commits. No conflict with #724, #716 and #712, which touch the same screens. Web only. Planned as {{plan:D10|D10 in the review's change list}}.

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

{{checks}}

**To try it:** start the workout on Home, switch on flight mode and finish it. Home says "Done today". Switch flight mode off, and the next day of your split appears.

## Risks

- On a day with several types, a split that follows your workouts counts one of them as enough, as the server does. A split by date needs all of them.
- A workout finished on another device shows only once this one has a connection.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ the rule is in a shared file (`upNextDone.ts`). The native app doesn't use it yet, so its Up next still offers the finished workout. This is recorded in `mobile/PARITY.md`.

Platforms: web (mobile gap recorded in mobile/PARITY.md)
