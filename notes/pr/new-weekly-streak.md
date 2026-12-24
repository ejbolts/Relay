Can be merged on its own, in any order. Planned as C1 in the review's change list (`docs/reviews/2026-12-24-app-review/CHANGES.md` in #678).

## What changed and why

The streak counted days in a row, so every rest day ended it. Somebody who trains Monday, Wednesday and Friday, week after week, always saw "1 day". Of 15 sample people who train, 3 had a streak at all.

**It now counts weeks.** One workout or cardio session keeps a week, and two weeks off in any eight are allowed, for a holiday or an illness.

- Home's week card says "12-week streak", from two weeks on.
- Home's calendar and profiles show the streak, and "Best 32" beside it when an earlier one was longer. Nobody sees a zero.
- A **?** on your own screens gives the rule in one sentence.
- No flame, no countdown and no "keep it alive".
- The card's title no longer breaks into "This / week" on narrow phones.

## Pictures

11 pictures are on the `pr-media` branch: open the folder `app-review-2026-12-24/weekly-streak`, which shows them with this text.

## How it was checked

- An independent reviewer wrote the rule a second time from its description and compared both on 8,000 random histories and 960 answers from the server: no difference. The browser's own preview while offline matched 2,376 of 2,376.
- Holidays, illness, late entries, weeks starting on Sunday, New Year, cardio-only weeks, future dates, deletion, import and undo.
- Privacy: friends see nothing they could not already work out from your calendar.
- Every width from 320 to 440 px in steps of 10, 690 and 1440 px, dark mode, 200% text, and streaks of 2 to 1,040 weeks.
- 63 backend, 165 web and 64 mobile tests around it pass. The review also found a crash with a workout dated in year 1; that is fixed and tested.

**To try it:** open Home with an account that trains a few days a week, tap the calendar button on **This week**, then the **?** beside **Streak**.

## Risks

- People see a different number from yesterday's. A third week off within eight takes a long streak down to a short one, which is why the best stays visible.
- The server adds one optional field, `week_streak`. `current_streak` stays as it is for installed apps, and no border or badge changes.
- Tried in Chromium only.

## Android and iOS

_Suggestion, not tested on Android/iOS._ The native app still shows the day streak. It can show `week_streak` with the words in the shared `weekStreak.ts`. Recorded in `mobile/PARITY.md`.

Platforms: web (mobile gap recorded in mobile/PARITY.md)

