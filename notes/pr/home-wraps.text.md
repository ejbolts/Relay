Can be merged on its own, in any order. Planned as A8 in the review's change list (`docs/reviews/2026-12-24-app-review/CHANGES.md` in #678).

## What changed and why

On phones, Home broke words and cut names. With cards at half width, "Up next" stood there one letter per line and "Edit split" ran into the next card.

- **Up next** lists one exercise per row, with its sets below the name.
- **A half-width "This week"** has a row for each day instead of seven narrow strips.
- **Narrow cards** keep words, names and buttons whole. Very long names stop at two lines.
- **The calendar's workout types, the training block's choices and pop-up titles** stay in one piece.
- **Opened comments come into view**, from the first one, without opening the keyboard. So does the summary of a session you close. If you scroll yourself, the page leaves you alone.

## Before and after

## Pictures

10 pictures are on the `pr-media` branch: open the folder `app-review-2026-12-24/home-wraps`, which shows them with this text.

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
