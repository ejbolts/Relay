Can be merged on its own, in any order. Planned as [C1 in the review's change list](`` https://github.com/ejbolts/Relay/blob/8455ab55122b985ae332610b37d61732d9135077/docs/reviews/2026-12-24-app-review/CHANGES.md#c1-a-streak-that-counts-weeks ``).

## What changed and why

The streak counted days in a row, so every rest day ended it. Somebody who trains Monday, Wednesday and Friday, week after week, always saw "1 day". Of 15 sample people who train, 3 had a streak at all.

**It now counts weeks.** One workout or cardio session keeps a week, and two weeks off in any eight are allowed, for a holiday or an illness.

- Home's week card says "12-week streak", from two weeks on.
- Home's calendar and profiles show the streak, and "Best 32" beside it when an earlier one was longer. Nobody sees a zero.
- A **?** on your own screens gives the rule in one sentence.
- No flame, no countdown and no "keep it alive".
- The card's title no longer breaks into "This / week" on narrow phones.

## Pictures

| Training Monday, Wednesday, Friday: before | After | After a longer break: the best stays |
| --- | --- | --- |
| **360 x 780** &lt;img width="250" alt="Before: streak 1 day" src="``` https://raw.githubusercontent.com/ejbolts/Relay/447bcc99536dd6dcb4638d5b4bd87a13a90d2886/app-review-2026-12-24/weekly-streak/features-home-calendar-mwf-before-360x780.jpg"&gt; ``` | &lt;img width="250" alt="After: streak 12 weeks" src="```` https://raw.githubusercontent.com/ejbolts/Relay/447bcc99536dd6dcb4638d5b4bd87a13a90d2886/app-review-2026-12-24/weekly-streak/features-home-calendar-mwf-after-360x780.jpg"&gt; ```` | &lt;img width="250" alt="After: streak 5 weeks, best 32" src="````` https://raw.githubusercontent.com/ejbolts/Relay/447bcc99536dd6dcb4638d5b4bd87a13a90d2886/app-review-2026-12-24/weekly-streak/features-home-calendar-oneweek-after-360x780.jpg"&gt; ````` |
| **390 x 844** &lt;img width="250" alt="Before: streak 1 day" src="`````` https://raw.githubusercontent.com/ejbolts/Relay/447bcc99536dd6dcb4638d5b4bd87a13a90d2886/app-review-2026-12-24/weekly-streak/features-home-calendar-mwf-before-390x844.jpg"&gt; `````` | &lt;img width="250" alt="After: streak 12 weeks" src="``````` https://raw.githubusercontent.com/ejbolts/Relay/447bcc99536dd6dcb4638d5b4bd87a13a90d2886/app-review-2026-12-24/weekly-streak/features-home-calendar-mwf-after-390x844.jpg"&gt; ``````` | &lt;img width="250" alt="After: the same on the profile" src="```````` https://raw.githubusercontent.com/ejbolts/Relay/447bcc99536dd6dcb4638d5b4bd87a13a90d2886/app-review-2026-12-24/weekly-streak/features-profile-consistency-oneweek-after-390x844.jpg"&gt; ```````` |
| **440 x 956** &lt;img width="250" alt="Before: streak 1 day" src="````````` https://raw.githubusercontent.com/ejbolts/Relay/447bcc99536dd6dcb4638d5b4bd87a13a90d2886/app-review-2026-12-24/weekly-streak/features-home-calendar-mwf-before-440x956.jpg"&gt; ````````` | &lt;img width="250" alt="After: streak 12 weeks" src="`````````` https://raw.githubusercontent.com/ejbolts/Relay/447bcc99536dd6dcb4638d5b4bd87a13a90d2886/app-review-2026-12-24/weekly-streak/features-home-calendar-mwf-after-440x956.jpg"&gt; `````````` | &lt;img width="250" alt="After: streak 5 weeks, best 32" src="``````````` https://raw.githubusercontent.com/ejbolts/Relay/447bcc99536dd6dcb4638d5b4bd87a13a90d2886/app-review-2026-12-24/weekly-streak/features-home-calendar-oneweek-after-440x956.jpg"&gt; ``````````` |

| Five years of training, before | After |
| --- | --- |
| &lt;img width="250" alt="Before: the title wraps, 29-day streak" src="```````````` https://raw.githubusercontent.com/ejbolts/Relay/447bcc99536dd6dcb4638d5b4bd87a13a90d2886/app-review-2026-12-24/weekly-streak/features-home-week-heavy-before-360x780.jpg"&gt; ```````````` | &lt;img width="250" alt="After: the title on one line, 270-week streak" src="````````````` https://raw.githubusercontent.com/ejbolts/Relay/447bcc99536dd6dcb4638d5b4bd87a13a90d2886/app-review-2026-12-24/weekly-streak/features-home-week-heavy-after-360x780.jpg"&gt; ````````````` |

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

---

---
_Generated by [Claude Code](https://claude.ai/code)_
