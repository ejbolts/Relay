# Review of A13: Body history that belongs to the app

`feature/body-history-colors` at 5126e230, on top of #679 and #717. Port 8429 ran my own build of that commit (goal checks partly on the builder's build, five CSS lines older).

## Verdict: **merge after fixes** (one must-fix: F1)

The table is clean and nothing turns red. But one case is green for the thing a member asked to avoid.

## Findings

**F1, must-fix. Falling out of the range on the other side is green.** Goal: keep 82 to 84 kg. 87 → 81 is green, and so is 78 → 84.5. Only the distance to the range counts (3 kg before, 1 kg after), so a 6 kg loss that ends *below* the range is praised.
- Shown by calling the rule (`changeStatus`, `bodyMeasurementHistory.ts`). Body's history did this on `develop` already; A13 brings it to Home, where 30 days make such a jump likelier. An old exact goal does the same (keep 80: 82 → 78.5).
- Fix: green only when the new weight is inside the range or still on the same side. Test both directions.

**F2, should-fix. Green praises any loss under a goal to lose**, also 82 → 60 with a target of 80. #717, which this branch contains, already decided to stay quiet about a low weight, one far past the target or a fast loss (`safeLoss`, `weighInCheck.ts`). Use that check for green, or let the owner decide it knowingly.

**F3, should-fix. "Opposite to weight-loss goal" is still said.** The red is gone, but a screen reader hears it and the arrow's tooltip shows it (`goalComparison`; "further from maintenance weight" too). Drop it for changes away from the goal, as the weekly review does. The native app shares it.

**F4, should-fix. Body fat has no name for a screen reader.** In the column layout it reads "21.5%" and "–": the header is hidden from it, and "estimate" beside the number is gone. Add hidden text "body fat". The stacked layout has it.

**F5, should-fix. Home's colour arrives late on every opening.** The caption is grey first, then green, 1.0 to 4.3 s later in 5 of 5 openings, 4 with saved goals (machine load about 50; phones not measured). The saved goals are read only once Home is on screen (`useBodyScreenPrefetch.ts`). Read them with Home's other saved copies. No wrong colour, no extra request.

**F6, optional. "−0.0 kg in 30 days" is green** for a loss of 0.02 kg. The weekly review calls that "same as the week before".

**F7, optional. `PARITY.md` names only `CheckInCard.tsx`.** The native Bodyweight card (`HalfCards.tsx:180`) shows every loss in green too.

## Checked and found fine

- **Goals over time:** no goal and before the first goal: grey. Lose, then gain: each row follows the goal of its day; week too. With a third goal (keep) checked by calling the rule. A goal removed in the app turns Home grey at once; Undo brings it back.
- **First check-in:** no arrow, no caption.
- **Edit and delete:** neighbouring rows and Home follow at once.
- **New Year** (browser clock 2 January 2027): "Jan 1", then "Dec 24 2026"; week "Dec 28 – Jan 3 2026–2027"; months right.
- **Layout** in pounds with a long note at 320 to 440 px, up to 200 % text, light and dark: no overlap, no sideways scroll by day, week or month. At 320 with 200 % the ⋮ menu passes the left edge and "Save changes" is cut; the menu was that wide before.
- **Menu:** 44 × 44 px; Escape closes it and returns the focus.
- **Friends** see an uncoloured number (from the code).
- **Native app** (code only): its arrow turns neutral after a reached goal; right.
- **Tests:** 79 of 79 in six related files.
- **Merge:** conflicts only with #698 (`lightMode.css`) and #699 (`TodayScreen.tsx`), one place each. The builder's resolutions fit.

## Not tested

The native app on a device, a real screen reader, the merged result of #698 and #699 in a browser, a goal changed on another device while Home stays open (from the code, Home keeps the old colour until Body or the app is opened again).
