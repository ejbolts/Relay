Can be merged on its own, in any order. Planned as [B3 in the review's change list](https://github.com/ejbolts/Relay/blob/c8e6d177d0fd934b98e72d77da694cd37884fbe0/docs/reviews/2026-12-24-app-review/CHANGES.md#b3-the-exercise-picker-opens-at-once).

## What changed and why

**Opening and typing.** "Add exercise" drew about 100 rows before anything showed, and drew them again for every letter. Opening and each search now start with 16 rows and add the rest a moment later, and a letter no longer waits for the results.

**The wrong exercise.** A tap while the list was changing could choose a row that had just moved under the finger. That happened in 84 of 150 real touches made during a change; now it is 0 of 73. Such a tap is ignored instead.

**Small phones.** Filters were cut off ("Body par", "Equipme"), "Add selected exercises 2" broke over two lines, and some details started with a dot. The filters now share a row, names use the whole width and the button says "Add 2 exercises".

## Before and after

| Before, 360 x 780 | After, 360 x 780 | After, 390 x 844 | After, 440 x 956 |
| --- | --- | --- | --- |
| <img width="250" alt="Before: cut filters, a two-line button and details that start with a dot" src="https://raw.githubusercontent.com/ejbolts/Relay/0722464724d895a6cfec4d453952f19e9f0ad705/app-review-2026-12-24/picker/logger-picker-two-chosen-before-360x780.jpg"> | <img width="250" alt="After at 360 pixels: whole filters and Add 2 exercises" src="https://raw.githubusercontent.com/ejbolts/Relay/0722464724d895a6cfec4d453952f19e9f0ad705/app-review-2026-12-24/picker/logger-picker-two-chosen-after-360x780.jpg"> | <img width="250" alt="After at 390 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/0722464724d895a6cfec4d453952f19e9f0ad705/app-review-2026-12-24/picker/logger-picker-two-chosen-after-390x844.jpg"> | <img width="250" alt="After at 440 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/0722464724d895a6cfec4d453952f19e9f0ad705/app-review-2026-12-24/picker/logger-picker-two-chosen-after-440x956.jpg"> |

| Before: opening and typing "curl" | After |
| --- | --- |
| ![Before: the picker opens and letters appear late](https://raw.githubusercontent.com/ejbolts/Relay/0722464724d895a6cfec4d453952f19e9f0ad705/app-review-2026-12-24/picker/logger-picker-open-type-before-360x780.gif) | ![After: the picker opens sooner and letters appear as they are typed](https://raw.githubusercontent.com/ejbolts/Relay/0722464724d895a6cfec4d453952f19e9f0ad705/app-review-2026-12-24/picker/logger-picker-open-type-after-360x780.gif) |

## Measurements

Sample accounts "regular" and "heavy", processor slowed four times, medians of 6 rounds each:

| | Before | After |
| --- | --- | --- |
| First rows after opening | 931 and 1,206 ms | 693 and 710 ms |
| A typed letter shows | 356 and 468 ms | 148 and 144 ms |
| The rows on screen match that letter | 308 and 438 ms | 372 and 409 ms |
| The whole list after opening | 1,131 and 1,602 ms | 1,724 and 1,574 ms |

So opening is 1.3 to 1.7 times and typing 2.4 to 3.2 times as fast. The price: with a regular account, the results of one letter come slightly later, and so do the rows below the screen. The first touch or scroll asks for those at once.

## How it was checked

- An independent reviewer tested it twice. The second time they found that quick taps on several rows could lose one (8 of 26). That is fixed: 0 of 27 were lost, with a test for each case.
- 14 random runs of fast typing, deleting and filtering gave no wrong, missing or doubled row.
- 320 to 1,440 px, dark mode, 200% text, keyboard, and a short window standing in for the on-screen keyboard.
- The picker's 33 tests, typecheck and lint pass.

**To try it:** start a workout, tap Add exercise, type "curl" quickly, choose two rows and add them.

## Risks

- A tap made while the results are changing can be ignored and needs a second tap. Of the taps that did land on the right row during a change, 8 of 39 were ignored too.
- The + for a new exercise now comes before the filters when moving with the Tab key.
- No real phone and no real screen reader was used.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ the native app has its own picker, which this does not change. The same faults may be worth a look there.

Platforms: web
