**No other pull request has to be merged first.** No migration. Planned as [A17 in the review's change list](https://github.com/ejbolts/Relay/blob/9502e2e91503cb1a4d325d3ea64955e2c6a06ed1/docs/reviews/2026-12-24-app-review/CHANGES.md#a17-exercise-pages-cardio-and-body-stay-in-one-piece).

## What changed and why

On phones, the exercise page, cardio and Body cut names in the middle and split numbers from their units: "Ellis Fa…", "83.3 / kg", "February go…". On the smallest phones a set was printed over its date.

- **Exercise page:** the name and the line below it take up to two lines, and so do friends' names. The PR badge stands in the same place in every row. On the narrowest phones a session's set goes under its date. Very large volumes read "3.1M" on the chart.
- **Cardio:** the four buttons of a session stand two by two. In Log cardio the activity's name is whole. The trend dates every second week on narrow phones, so the dates don't touch.
- **Body:** the three figures at the top stay whole.
- **Friends:** a friend request shows the whole name.
- **Share sheet:** each stat's name stands beside its tick box.

## Before and after

| Before | After |
| --- | --- |
| <img width="250" alt="Before at 360 pixels: the name in a friend request is cut" src="https://raw.githubusercontent.com/ejbolts/Relay/c4261bce98e05a1a9a22250763e8153b3ec05fd9/app-review-2026-12-24/page-wraps/friend-request-before-360x780.jpg"> | <img width="250" alt="After at 360 pixels: the whole name, with Accept and Decline below it" src="https://raw.githubusercontent.com/ejbolts/Relay/c4261bce98e05a1a9a22250763e8153b3ec05fd9/app-review-2026-12-24/page-wraps/friend-request-after-360x780.jpg"> |
| <img width="250" alt="Before at 360 pixels: Delete stands alone on a second row" src="https://raw.githubusercontent.com/ejbolts/Relay/c4261bce98e05a1a9a22250763e8153b3ec05fd9/app-review-2026-12-24/page-wraps/cardio-actions-before-360x780.jpg"> | <img width="250" alt="After at 360 pixels: the four buttons stand two by two" src="https://raw.githubusercontent.com/ejbolts/Relay/c4261bce98e05a1a9a22250763e8153b3ec05fd9/app-review-2026-12-24/page-wraps/cardio-actions-after-360x780.jpg"> |
| <img width="250" alt="Before at 360 pixels: February goal and the date are cut" src="https://raw.githubusercontent.com/ejbolts/Relay/c4261bce98e05a1a9a22250763e8153b3ec05fd9/app-review-2026-12-24/page-wraps/body-top-before-360x780.jpg"> | <img width="250" alt="After at 360 pixels: every figure and label is whole" src="https://raw.githubusercontent.com/ejbolts/Relay/c4261bce98e05a1a9a22250763e8153b3ec05fd9/app-review-2026-12-24/page-wraps/body-top-after-360x780.jpg"> |
| <img width="250" alt="Before at 390 pixels: Personal records and its box are apart" src="https://raw.githubusercontent.com/ejbolts/Relay/c4261bce98e05a1a9a22250763e8153b3ec05fd9/app-review-2026-12-24/page-wraps/share-sheet-before-390x844.jpg"> | <img width="250" alt="After at 390 pixels: every name stands beside its box" src="https://raw.githubusercontent.com/ejbolts/Relay/c4261bce98e05a1a9a22250763e8153b3ec05fd9/app-review-2026-12-24/page-wraps/share-sheet-after-390x844.jpg"> |
| <img width="250" alt="Before at 440 pixels: the exercise page" src="https://raw.githubusercontent.com/ejbolts/Relay/c4261bce98e05a1a9a22250763e8153b3ec05fd9/app-review-2026-12-24/page-wraps/exercise-top-before-440x956.jpg"> | <img width="250" alt="After at 440 pixels: the exercise page with the line below its name in full" src="https://raw.githubusercontent.com/ejbolts/Relay/c4261bce98e05a1a9a22250763e8153b3ec05fd9/app-review-2026-12-24/page-wraps/exercise-top-after-440x956.jpg"> |
| <img width="250" alt="Before at 390 pixels: the activity name is cut" src="https://raw.githubusercontent.com/ejbolts/Relay/c4261bce98e05a1a9a22250763e8153b3ec05fd9/app-review-2026-12-24/page-wraps/cardio-log-before-390x844.jpg"> | <img width="250" alt="After at 390 pixels: the activity name is whole and the page has the same height" src="https://raw.githubusercontent.com/ejbolts/Relay/c4261bce98e05a1a9a22250763e8153b3ec05fd9/app-review-2026-12-24/page-wraps/cardio-log-after-390x844.jpg"> |

On the smallest phones (320 pixels):

| Before | After |
| --- | --- |
| <img width="250" alt="Before at 320 pixels: the set is printed over its date" src="https://raw.githubusercontent.com/ejbolts/Relay/c4261bce98e05a1a9a22250763e8153b3ec05fd9/app-review-2026-12-24/page-wraps/exercise-sessions-before-320x568.jpg"> | <img width="250" alt="After at 320 pixels: the set stands under its date" src="https://raw.githubusercontent.com/ejbolts/Relay/c4261bce98e05a1a9a22250763e8153b3ec05fd9/app-review-2026-12-24/page-wraps/exercise-sessions-after-320x568.jpg"> |

## How it was checked

- **Wrapping script,** before and after on the same day at 15 widths from 320 to 440 px, with a regular account. Places with cut or wrapped text:

| Screens | Before | After |
| --- | --- | --- |
| Exercise page | 161 | 46 |
| Cardio | 149 | 5 |
| Body | 245 | 83 |
| Friends | 120 | 97 |

- What is left is mostly a name on two lines that was cut before, very long sample names, and one false alarm in Body's last row.
- **720 real taps** just inside the edges of the changed controls, at five widths, all reached the right one.
- **Also looked at:** dark theme, text at 150% and 200%, and wide screens (690 and 1440 px), where the pages are the same as before or better.
- **An independent reviewer** went through it twice. Both faults found are fixed: Log cardio had become longer than needed, and PR badges stood in different places in one list.
- Related tests, typecheck, lint and build. On our very busy test machine the two largest test files needed a longer time limit, so the checks of this pull request are the ones that count.

**To try it:** open an exercise, a cardio session, Body and Social > Friends on a narrow phone.

## Risks

- **Some pages are longer.** From 360 to 424 px every PR badge stands under its date. That adds 18 px for each badge that used to fit beside it: 72 px for an exercise with five badges at 412 px.
- Log cardio is about 60 px longer on phones 344 to 358 px wide, and unchanged from 360 px. A friend request is up to 57 px taller at 360 px, and 64 px at 320 px.
- With 200% text some names still break inside a word.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ let exercise names, the line below them and friends' names take two lines, and put a session's set under its date on narrow phones. Recorded in `mobile/PARITY.md`.

Platforms: web (mobile gap recorded in mobile/PARITY.md)
