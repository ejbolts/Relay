**Merge #727 first.** This branch contains its commits. #724, #716 and #712 touch the same screens: they merge without a conflict, and the closest tests pass with all of them together. Web only. Planned as [D10 in the review's change list](https://github.com/ejbolts/Relay/blob/61955aa2986daf024b76c37d77a2a4b7317a1776/docs/reviews/2026-12-24-app-review/CHANGES.md#d10-after-finishing-without-signal-home-moves-on).

## What changed and why

Without a connection, Home kept saying "Up next" with a Start button for the workout you had just finished. Share and Resume workout were grey, without a reason.

- **Home shows the day as done:** "Done today", the day's name and one button, **Start another workout**. On a split that follows your workouts, one line says that the next workout shows once this one has synced. The Start menu leaves out Up next, and Skip is hidden, because there is nothing left to skip.
- **After closing the app:** it stays that way without signal, and on a split that follows your workouts also after midnight ("Done yesterday"). Once the workout has synced, the next day of your split appears.
- **A split by date moves on at midnight, also without signal:** Home and the Start menu then offer today's planned workout or rest day. Before, they stayed on the day the phone last heard from the server.
- **The reason in the pop-up:** "You can share or resume it once it has synced." It shows only without a connection.
- **Not by mistake:** a discarded or refused workout, a workout of another type and one from before your split started don't mark the day as done. A workout added to an earlier day does so only where the server moves the split on too.

**This also changes something with signal.** On a split by date, the day stays the same until midnight. Home used to offer it again after you had done it. Now it stays "Done today".

**The other half of a mixed day:** after Upper on an Upper + Cardio day, cardio finished without signal belongs to that day, as the server counts it. A Cardio day that comes next stays Up next.

**Why Home doesn't name the next day of a split that follows your workouts:** that day depends on what was logged, also on other devices, and only the server knows all of it. A split by date depends on the calendar alone, which the phone already has.

## Before and after

| Home after finishing without signal, before | After |
| --- | --- |
| <img width="250" alt="Before at 390 pixels: Up next still offers the finished upper body day, with Start workout" src="https://raw.githubusercontent.com/ejbolts/Relay/de165d02784c8fc7adc45f0bc0f38a864b0bfb96/app-review-2026-12-24/home-moves-on/home-before-390x844.jpg"> | <img width="250" alt="After at 390 pixels: Done today, Upper body day, and one button, Start another workout" src="https://raw.githubusercontent.com/ejbolts/Relay/de165d02784c8fc7adc45f0bc0f38a864b0bfb96/app-review-2026-12-24/home-moves-on/home-after-390x844.jpg"> |

| The pop-up, before | After |
| --- | --- |
| <img width="250" alt="Before at 390 pixels: Share and Resume workout are grey without a reason" src="https://raw.githubusercontent.com/ejbolts/Relay/de165d02784c8fc7adc45f0bc0f38a864b0bfb96/app-review-2026-12-24/home-moves-on/finish-popup-before-390x844.jpg"> | <img width="250" alt="After at 390 pixels: a line under the grey buttons says they work once the workout has synced" src="https://raw.githubusercontent.com/ejbolts/Relay/de165d02784c8fc7adc45f0bc0f38a864b0bfb96/app-review-2026-12-24/home-moves-on/finish-popup-after-390x844.jpg"> |

<details><summary>Home at 360 and 440 pixels, and in dark</summary>

| | Before | After |
| --- | --- | --- |
| 360 | <img width="250" alt="Before at 360 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/de165d02784c8fc7adc45f0bc0f38a864b0bfb96/app-review-2026-12-24/home-moves-on/home-before-360x780.jpg"> | <img width="250" alt="After at 360 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/de165d02784c8fc7adc45f0bc0f38a864b0bfb96/app-review-2026-12-24/home-moves-on/home-after-360x780.jpg"> |
| 440 | <img width="250" alt="Before at 440 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/de165d02784c8fc7adc45f0bc0f38a864b0bfb96/app-review-2026-12-24/home-moves-on/home-before-440x956.jpg"> | <img width="250" alt="After at 440 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/de165d02784c8fc7adc45f0bc0f38a864b0bfb96/app-review-2026-12-24/home-moves-on/home-after-440x956.jpg"> |
| 390, dark | <img width="250" alt="Before in dark" src="https://raw.githubusercontent.com/ejbolts/Relay/de165d02784c8fc7adc45f0bc0f38a864b0bfb96/app-review-2026-12-24/home-moves-on/home-before-390x844-dark.jpg"> | <img width="250" alt="After in dark" src="https://raw.githubusercontent.com/ejbolts/Relay/de165d02784c8fc7adc45f0bc0f38a864b0bfb96/app-review-2026-12-24/home-moves-on/home-after-390x844-dark.jpg"> |

</details>

<details><summary>The pop-up at 360 and 440 pixels</summary>

| | Before | After |
| --- | --- | --- |
| 360 | <img width="250" alt="Before at 360 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/de165d02784c8fc7adc45f0bc0f38a864b0bfb96/app-review-2026-12-24/home-moves-on/finish-popup-before-360x780.jpg"> | <img width="250" alt="After at 360 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/de165d02784c8fc7adc45f0bc0f38a864b0bfb96/app-review-2026-12-24/home-moves-on/finish-popup-after-360x780.jpg"> |
| 440 | <img width="250" alt="Before at 440 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/de165d02784c8fc7adc45f0bc0f38a864b0bfb96/app-review-2026-12-24/home-moves-on/finish-popup-before-440x956.jpg"> | <img width="250" alt="After at 440 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/de165d02784c8fc7adc45f0bc0f38a864b0bfb96/app-review-2026-12-24/home-moves-on/finish-popup-after-440x956.jpg"> |

</details>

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
| Split by date, opened at 08:00 the next day without signal | Up next, with today's workout |
| A workout added to the day before the split started | Up next, as before |
| Changed on a second device to another type or date, and back | Up next within 7 seconds, then Done today again |

- **New tests:** six for Home and the pop-up. The four that show the change fail without it. The two rules have 18 more, with days that have several types, rest days, a skipped day and an answer from the server that got lost.
- **The phone's day against the server's:** 18,017 random splits by date, with rest days, skips, removed types and up to 35 days offline. Today's day was the same every time.
- **The phone's answer against the server's** on splits that follow workouts and splits by date: 30,000 random cases with mixed and rest days, skips, several workouts in any order, and midnight (from an outside review, which found that a second cardio day was marked done too soon). Before syncing, Home never called a day done that the server names again afterwards. 20 of these cases stay as one table that the web and the server tests both read; eight fail with the old rule. An independent recheck with its own 40,000 cases found one more: a saved workout resumed without signal counted twice. That is fixed too.
- 725 related web tests in 47 files, the typecheck, eslint, Prettier and the build.
- With all open pull requests merged together: no conflict, the typecheck passes, and so do 235 tests around Home, the pop-up and splits.
- Pictures at 360, 390 and 440 pixels, and Home in dark at 390. The pop-up at 16 widths from 320 to 440: the new line fits on one line from 340. The workout's name in the title takes two lines up to 340; this change doesn't touch the title.

**To try it:** start the workout on Home, switch on flight mode and finish it. Home says "Done today". Switch flight mode off, and the next day of your split appears. On a split by date, it appears at midnight instead.

## Risks

- On a split that follows your workouts, the week card still plans the finished workout for today until it has synced, as it does now. Its pop-up can start it again. Only Up next and the Start menu change here.
- The rule for splits that follow workouts now exists on the phone and on the server. The shared table keeps them equal; whoever changes one side has to change the other.
- As on `develop`, the server counts a workout without a start time before the others of its day. The cardio form sends none. So on Upper, Cardio, Lower, cardio logged with the form after an Upper with a start time does not complete the Cardio day, with or without signal. Home now says the same before and after syncing.
- On a day with several types, a split that follows your workouts counts one of them as enough, as the server does. A split by date needs all of them.
- On a split by date with a routine, a day the phone was not sent before going offline starts with the exercises saved for its workout type, or those of the last such workout, instead of the routine's.
- A workout finished on another device shows only once this one has a connection.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ the rules are in shared files (`upNextDone.ts` and `upNextToday.ts`). The native app doesn't use them yet, so its Up next still offers the finished workout, and stays on yesterday after a night without signal. This is recorded in `mobile/PARITY.md`.

Platforms: web (mobile gap recorded in mobile/PARITY.md)
