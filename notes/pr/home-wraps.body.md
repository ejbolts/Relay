Can be merged on its own, in any order. Planned as [A8 in the review's change list](https://github.com/ejbolts/Relay/blob/72cd232d25e9fd7c31bdb4f9a026221674d6b8d4/docs/reviews/2026-12-24-app-review/CHANGES.md#a8-home-the-calendar-and-training-blocks-stay-in-one-piece).

## What changed and why

On phones, Home broke words and cut names. With cards at half width, "Up next" stood there one letter per line and "Edit split" ran into the next card.

- **Up next** lists one exercise per row, with its sets below the name.
- **A half-width "This week"** has a row for each day instead of seven narrow strips.
- **Narrow cards** keep words, names and buttons whole. Very long names stop at two lines.
- **The calendar's workout types, the training block's choices and pop-up titles** stay in one piece.
- **Opened comments come into view**, from the first one, without opening the keyboard. So does the summary of a session you close. If you scroll yourself, the page leaves you alone.

## Before and after

| Half width, before | After |
| --- | --- |
| <img width="250" alt="Before at 360 pixels: Up next one letter per line, week days in narrow strips" src="https://raw.githubusercontent.com/ejbolts/Relay/6f5cbbdc8bda0699aa27a3c3130887b258883f45/app-review-2026-12-24/home-wraps/home-half-width-before-360x780.jpg"> | <img width="250" alt="After at 360 pixels: whole words, one row per exercise and per day" src="https://raw.githubusercontent.com/ejbolts/Relay/6f5cbbdc8bda0699aa27a3c3130887b258883f45/app-review-2026-12-24/home-wraps/home-half-width-after-360x780.jpg"> |
| <img width="250" alt="Before at 440 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/6f5cbbdc8bda0699aa27a3c3130887b258883f45/app-review-2026-12-24/home-wraps/home-half-width-before-440x956.jpg"> | <img width="250" alt="After at 440 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/6f5cbbdc8bda0699aa27a3c3130887b258883f45/app-review-2026-12-24/home-wraps/home-half-width-after-440x956.jpg"> |
| <img width="250" alt="Before at 390 pixels: friends' names and buttons in odd places" src="https://raw.githubusercontent.com/ejbolts/Relay/6f5cbbdc8bda0699aa27a3c3130887b258883f45/app-review-2026-12-24/home-wraps/home-half-width-friends-before-390x844.jpg"> | <img width="250" alt="After at 390 pixels: name, workout, time and buttons each in their place" src="https://raw.githubusercontent.com/ejbolts/Relay/6f5cbbdc8bda0699aa27a3c3130887b258883f45/app-review-2026-12-24/home-wraps/home-half-width-friends-after-390x844.jpg"> |

| Training block, before | After |
| --- | --- |
| <img width="250" alt="Before at 360 pixels: choices broken over two lines" src="https://raw.githubusercontent.com/ejbolts/Relay/6f5cbbdc8bda0699aa27a3c3130887b258883f45/app-review-2026-12-24/home-wraps/dialog-training-block-before-360x780.jpg"> | <img width="250" alt="After at 360 pixels: one choice per row" src="https://raw.githubusercontent.com/ejbolts/Relay/6f5cbbdc8bda0699aa27a3c3130887b258883f45/app-review-2026-12-24/home-wraps/dialog-training-block-after-360x780.jpg"> |

| Opening comments near the bottom of the screen, before | After |
| --- | --- |
| ![Before: the comments open below the screen](https://raw.githubusercontent.com/ejbolts/Relay/6f5cbbdc8bda0699aa27a3c3130887b258883f45/app-review-2026-12-24/home-wraps/social-comments-open-before-390x844.gif) | ![After: the page brings the comments into view](https://raw.githubusercontent.com/ejbolts/Relay/6f5cbbdc8bda0699aa27a3c3130887b258883f45/app-review-2026-12-24/home-wraps/social-comments-open-after-390x844.gif) |

## How it was checked

- A script looks for broken words, cut names and overlaps at 320 to 440 px. On Home it found 105 before and 7 now; around training blocks 114 and 22.
- An independent reviewer found two faults: at very large text the check-in card lost its fields, and a long comment thread opened at its end. Both are fixed and tested, with 1, 8 and 24 comments.
- All 18 Home cards at 150% and 200% browser text, dark mode, reduced motion, and up to 1,440 px.
- Related tests, typecheck, lint and build.

**To try it:** on a 360 px wide phone, set Up next and This week to half width. In Social, tap the comment button of a card near the bottom of the screen.

## Risks

Some cards get taller:

| Card | Width of the phone | Before | After |
| --- | --- | --- | --- |
| Up next, full width | 360 to 412 px | 275 px | 291 px |
| Up next, full width | 440 px | 242 px | 291 px |
| Recent Friends Activity, full width | 360 to 690 px | 501 px | 541 px |
| This week, half width beside a short card | 390 and 440 px | 117 px | 415 px |

The last one leaves a blank beside the shorter card. Full width avoids it.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ list Up next one exercise per row there too, and bring opened comments into view without focusing the field.

Platforms: web (mobile gap recorded in mobile/PARITY.md)
