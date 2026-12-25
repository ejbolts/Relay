**Merge #723 first** (it needs #702). This branch contains their commits, only because the release note stands beside theirs; the code does not need them. Until then their changes show up here too. Afterwards it can be merged in any order. No server change and no migration. Planned as [D24 in the review's change list](https://github.com/ejbolts/Relay/blob/72d74125a729f39c2b350220d56f62ca46649628/docs/reviews/2026-12-24-app-review/CHANGES.md#d24-the-handles-for-reordering-stay-on-screen).

## What changed and why

Two faults in **Reorder exercises** of a live workout. Both are in `develop` but not in the released 1.4.2, whose workout menu still has Move earlier and Move later. So this is best merged before 1.5.0 goes out.

- **The handles were off the screen.** One long exercise name made the whole list as wide as that name: the handles ended up 807 px from the left on a 390 px phone, for every exercise. No finger could move anything. The list now keeps to the sheet, and a long name takes two lines.
- **Dragging down closed the sheet,** also with ordinary names. The sheet's own swipe to close followed the same finger: the row ran ahead of it, and from two places down the sheet closed when you let go. A drag on a handle now moves only its row.

| Finger drag, first exercise | Before | After |
| --- | --- | --- |
| Two places down: the sheet moves | 104 px, then closes | 0 px |
| Four places down: the sheet moves | 208 px, then closes | 0 px |
| Quick flick of two places | closes | stays open |

In large text, names get a third line and the handles and spaces stay narrow, so "Barbell Bench Press" is readable in full at 200 %. The rows are always equally high, because a drag counts places in rows.

## Pictures

| Size | Before | After |
| --- | --- | --- |
| 360 × 780 | <img width="250" alt="Before at 360 × 780: names run out of the sheet and no handle shows" src="https://raw.githubusercontent.com/ejbolts/Relay/8cd106f963a3d1714c8fa1ff7e7fa5108f730284/app-review-2026-12-24/reorder-handles/workout-reorder-sheet-before-360x780.jpg"> | <img width="250" alt="After at 360 × 780: long names on two lines, a handle on every row" src="https://raw.githubusercontent.com/ejbolts/Relay/8cd106f963a3d1714c8fa1ff7e7fa5108f730284/app-review-2026-12-24/reorder-handles/workout-reorder-sheet-after-360x780.jpg"> |
| 390 × 844 | <img width="250" alt="Before at 390 × 844: names run out of the sheet and no handle shows" src="https://raw.githubusercontent.com/ejbolts/Relay/8cd106f963a3d1714c8fa1ff7e7fa5108f730284/app-review-2026-12-24/reorder-handles/workout-reorder-sheet-before-390x844.jpg"> | <img width="250" alt="After at 390 × 844: long names on two lines, a handle on every row" src="https://raw.githubusercontent.com/ejbolts/Relay/8cd106f963a3d1714c8fa1ff7e7fa5108f730284/app-review-2026-12-24/reorder-handles/workout-reorder-sheet-after-390x844.jpg"> |
| 440 × 956 | <img width="250" alt="Before at 440 × 956: names run out of the sheet and no handle shows" src="https://raw.githubusercontent.com/ejbolts/Relay/8cd106f963a3d1714c8fa1ff7e7fa5108f730284/app-review-2026-12-24/reorder-handles/workout-reorder-sheet-before-440x956.jpg"> | <img width="250" alt="After at 440 × 956: long names on two lines, a handle on every row" src="https://raw.githubusercontent.com/ejbolts/Relay/8cd106f963a3d1714c8fa1ff7e7fa5108f730284/app-review-2026-12-24/reorder-handles/workout-reorder-sheet-after-440x956.jpg"> |

_The sample account with very long names._

| Before, dragging | After, dragging | After, dark | After, 200 % text |
| --- | --- | --- | --- |
| <img width="250" alt="Before: the sheet slides down with the row" src="https://raw.githubusercontent.com/ejbolts/Relay/8cd106f963a3d1714c8fa1ff7e7fa5108f730284/app-review-2026-12-24/reorder-handles/workout-reorder-dragging-before-390x844.jpg"> | <img width="250" alt="After: the sheet stays and the row is under the finger" src="https://raw.githubusercontent.com/ejbolts/Relay/8cd106f963a3d1714c8fa1ff7e7fa5108f730284/app-review-2026-12-24/reorder-handles/workout-reorder-dragging-after-390x844.jpg"> | <img width="250" alt="The sheet in the dark theme" src="https://raw.githubusercontent.com/ejbolts/Relay/8cd106f963a3d1714c8fa1ff7e7fa5108f730284/app-review-2026-12-24/reorder-handles/workout-reorder-sheet-dark-after-390x844.jpg"> | <img width="250" alt="The sheet at 200 percent text: names on up to three lines" src="https://raw.githubusercontent.com/ejbolts/Relay/8cd106f963a3d1714c8fa1ff7e7fa5108f730284/app-review-2026-12-24/reorder-handles/workout-reorder-sheet-after-text200-390x844.jpg"> |

_An ordinary workout while a finger drags the first exercise two places down, then the dark theme and 200 % text._

## How it was checked, and how to try it

- **Handles:** at 320 to 440 px in steps of 10, three folding sizes and 1440 px, every handle is inside the sheet and can be reached, 44 × 44 px. The same from 320 to 440 px at 200 % text. Rows have one height each time.
- **Moving:** dragging with a finger and with a mouse, up and down, slow and quick, gives the right order. The arrow keys move a row one place, the focus goes with it, and the new place is announced.
- **Swiping the sheet away** still works, on a name and on the title.
- **Other lists with the longest names:** the superset, swap and merge sheets and the live workout keep to the screen at 320 and 390 px. The split editor had the same fault; #723 repairs it, checked here.
- **Tests:** one reads the style sheet (width, lines, equal rows), one drags a finger down on a handle. Both fail without the fix. The popup, sheet and workout recovery tests pass (232), as do typecheck, eslint, prettier and the build.

**To try it:** resume a workout, give an exercise a very long name, open its three dots, then **Reorder exercises**. Drag the first one to the bottom.

## Risks

- `useSheetDismiss.ts` serves every sheet. The one new line only looks for a reorder handle, and only this sheet has them.
- The release note describes the new sheet itself, because no released version had it and 1.5.0's notes did not mention it.
- A name longer than two lines (three in large text) ends in "…". Screen readers still hear all of it.
- The list does not scroll by itself during a drag, as before. In a workout of 30 exercises, one drag brings the first to place 13 at most; after that, scroll and drag again, or use the arrow keys.
- With a long workout in large text the list scrolls sooner, since every row is higher.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ no change needed for the web's faults. The native app has its own list, where you hold a row to move it. It cuts a long name after one line, which `mobile/PARITY.md` now records. Worth trying there: a long drag down inside the sheet.

Platforms: web (mobile gap recorded in mobile/PARITY.md)
