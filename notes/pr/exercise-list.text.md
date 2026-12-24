Can be merged on its own, in any order. Planned as A7 in the review's change list (`docs/reviews/2026-12-24-app-review/CHANGES.md` in #678).

## What changed and why

In Training > Exercises, the grey line under every name broke on phones, sometimes inside the date ("Dec / 22"), and names such as "Romanian Deadlift" took two lines at 390 px.

- **The name has the row's full width.** Muscle, equipment and date stand below it, the number and chart beside those.
- **More fits on the screen:** 7 exercises instead of 6 at 390 x 844, and 9 instead of 4 for a new account.
- **Large text:** the number moves below the words. Before, names stood there one letter per line.
- **Earlier years:** an exercise last trained in an earlier year shows that year, with its day ("Dec 22, 2025").
- **A very long name** ends in "…" after two lines. The "?" beside it opens the whole name, and that pop-up no longer cuts a name without spaces.

## Before and after

## Pictures

10 pictures are on the `pr-media` branch: open the folder `app-review-2026-12-24/exercise-list`, which shows them with this text.

## How it was checked

- An independent reviewer built it beside the old version and found three faults, all fixed: dates of an earlier year had lost their day, a long name without spaces was cut in the pop-up, and words split at 125% text. The reviewer's own scripts were run again on the fixed version, with the clock set to 2 January.
- 105 real taps at 320, 360 and 390 px: name, number and initials always open the exercise, the "?" always its pop-up.
- 320 to 1,440 px, light, dark and OLED, text at 150% and 200%, kilograms and pounds, trends that load slowly or fail.
- Drawing the list is not slower: 93 ms before, 89 ms after (one paired run on a busy machine).
- Related tests, typecheck, lint and build.

**To try it:** open Training > Exercises on a phone, tap a row, tap a "?", then search for "press".

## Risks

Layout only: search, filters, sorting and saved data are untouched. The "?" now sits after the name, and its touch area covers part of the grey line. A tap that misses there opens the pop-up instead of the exercise; one tap closes it.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ the native list has the same narrow name column and could use the same layout.

Platforms: web (mobile gap recorded in mobile/PARITY.md)
