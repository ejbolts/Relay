**Merge #702 first.** This branch contains its commits. After that it can be merged in any order. Planned as [A18 in the review's change list](https://github.com/ejbolts/Relay/blob/d7741620f219a5819070ca8a0b3181d6088ce111/docs/reviews/2026-12-24-app-review/CHANGES.md#a18-the-split-editor-and-settings-stay-in-one-piece).

## What changed and why

With a long workout type, the split editor's day grew wider than the phone. The buttons for more sets, for moving a day and an exercise's menu were cut off at the edge. In Settings, "Choose CSV file" and "Download backup" broke onto two lines.

- **Split editor:** no button is cut off, and exercise names and their muscles show in full.
- **Weekly volume:** the card keeps its layout. "Mid / Upper Back" takes two lines on the narrowest phones instead of ending in "…".
- **Weekly volume, one muscle:** the exercise name has its own row on phones up to 390 px wide.
- **Your splits:** the template names stay on one line.
- **Settings:** two buttons that don't fit side by side take a row each.
- **Easier to hit:** small buttons in the split editor and Your splits take a 44 px press. Some were 25 to 40 px.

The exercises of a workout type in Settings use the same cards and change with them.

## Before and after

| Split editor, long workout type, before | After |
| --- | --- |
| <img width="250" alt="Before at 360 pixels: the set buttons and the menu are cut off at the right edge" src="https://raw.githubusercontent.com/ejbolts/Relay/74c69c14e3aba6049278e1162d480f242f4b0c04/app-review-2026-12-24/split-wraps/split-editor-day-before-edge-360x780.jpg"> | <img width="250" alt="After at 360 pixels: every button is on the screen and the names are whole" src="https://raw.githubusercontent.com/ejbolts/Relay/74c69c14e3aba6049278e1162d480f242f4b0c04/app-review-2026-12-24/split-wraps/split-editor-day-after-edge-360x780.jpg"> |

| Top of the editor, before | After |
| --- | --- |
| <img width="250" alt="Before at 390 pixels: exercise name on two lines, muscles cut" src="https://raw.githubusercontent.com/ejbolts/Relay/74c69c14e3aba6049278e1162d480f242f4b0c04/app-review-2026-12-24/split-wraps/split-editor-top-before-390x844.jpg"> | <img width="250" alt="After at 390 pixels: the same weekly volume, exercise name and muscles whole" src="https://raw.githubusercontent.com/ejbolts/Relay/74c69c14e3aba6049278e1162d480f242f4b0c04/app-review-2026-12-24/split-wraps/split-editor-top-after-390x844.jpg"> |
| <img width="250" alt="Before at 390 pixels, dark" src="https://raw.githubusercontent.com/ejbolts/Relay/74c69c14e3aba6049278e1162d480f242f4b0c04/app-review-2026-12-24/split-wraps/split-editor-top-before-dark-390x844.jpg"> | <img width="250" alt="After at 390 pixels, dark" src="https://raw.githubusercontent.com/ejbolts/Relay/74c69c14e3aba6049278e1162d480f242f4b0c04/app-review-2026-12-24/split-wraps/split-editor-top-after-dark-390x844.jpg"> |

| One muscle, before | After |
| --- | --- |
| <img width="250" alt="Before at 360 pixels: exercise names break beside the set buttons" src="https://raw.githubusercontent.com/ejbolts/Relay/74c69c14e3aba6049278e1162d480f242f4b0c04/app-review-2026-12-24/split-wraps/split-volume-sheet-before-360x780.jpg"> | <img width="250" alt="After at 360 pixels: each exercise name on a row of its own" src="https://raw.githubusercontent.com/ejbolts/Relay/74c69c14e3aba6049278e1162d480f242f4b0c04/app-review-2026-12-24/split-wraps/split-volume-sheet-after-360x780.jpg"> |

| Settings, Data, before | After |
| --- | --- |
| <img width="250" alt="Before at 360 pixels: Download backup on two lines" src="https://raw.githubusercontent.com/ejbolts/Relay/74c69c14e3aba6049278e1162d480f242f4b0c04/app-review-2026-12-24/split-wraps/settings-backup-before-360x780.jpg"> | <img width="250" alt="After at 360 pixels: Download backup on one line" src="https://raw.githubusercontent.com/ejbolts/Relay/74c69c14e3aba6049278e1162d480f242f4b0c04/app-review-2026-12-24/split-wraps/settings-backup-after-360x780.jpg"> |

## How it was checked

- A script looks for broken words, cut names and small targets at 320 to 440 px. On the split screens it went from about 60 to 17 places with wrapped or cut text, and from 67 to 7 small targets. Of the 17, 11 are very long sample names and 4 are "Mid / Upper Back" on two lines at 320 px, once per screen. Of the 7, 5 are the muscle rows in Weekly volume, which stay 38 px high and half a screen wide.
- **Weekly volume**, measured at 320 to 440 px with normal and 200% text in the three sample accounts that have a split: the bars are as long as before (142 px at 360; longer with 200% text), no name or number is cut or touches another, and more sets never draw a shorter bar.
- An independent reviewer looked twice. The faults found are fixed: a remove button that lay over the workout type, a set stepper that dropped to a row of its own, and a first day that started much lower than before. Weekly volume with three muscles across was tried and taken back, because its bars became too short.
- 240 taps on a second workout type and its remove button all did the right thing, at six widths and four text sizes.
- Every moved button was pressed on three phone sizes and on a desktop size, in light and dark.
- Related tests, typecheck, lint and build. No automated test guards the tap areas, because the test tool has no layout; they were measured in the browser.

**To try it:** open Edit split, give a day a long workout type and look at the set buttons. Then open Settings > Data & connections on a narrow phone.

## Risks

- Below 387 px it is a trade: each exercise card is about 11 to 16 px taller, because its buttons are larger and all its muscles show. From 387 px the height is about the same as before.
- The first training day starts 5 px lower than before, and 17 px at 320 px wide, because the split's name and the buttons above Weekly volume are 44 px high now. At 200% text it is up to 27 px at 320 px.
- With 200% text a few Settings labels still wrap, fewer than before.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ check the app's split editor with a long workout type and with large text. No shared rule changed.

Platforms: web
