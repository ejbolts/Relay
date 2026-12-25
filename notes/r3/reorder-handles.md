# D24 The handles for reordering stay on screen

**Done:** built, checked, pushed. `feature/reorder-handles-on-screen`, head `83c4e843`, on `feature/split-editor-in-one-piece` (#723, which contains #702; no open pull request touches the reorder sheet). **Correction for CHANGES.md D24:** "The released app has it too" is wrong. The sheet came on 15 December (`54d5f22f`) and is not in v1.4.2. The fault is in `develop`, so in the coming 1.5.0. **Left:** nothing; the lead opens the pull request (`pr/reorder-handles.md`).

## What changed
- `frontend/src/exerciseReorder.css`: list column `minmax(0, 1fr)`; names on two lines inside the row's old height (46 px); in large text (`@container (max-width: 13rem)`) three lines in rows of 3.75rem, handle 44 px wide, less padding.
- `frontend/src/useSheetDismiss.ts`: a touch on `[data-reorder-key]` never starts the sheet's swipe to close.
- `ExerciseReorderSheet.test.tsx` (finger drag down), `exerciseReorderStyles.test.ts` (new); release note after "Split editor and Settings".

## A second fault, found while checking the drag (on base too)
Dragging a handle down also dragged the sheet. Measured with real touch events, sample-regular, five ordinary names, base: two places down, sheet 104 px lower, row 104 px ahead of the finger, sheet closes on release; four places 208 px, closes; quick flick closes. The order was still saved. After: 0 px, stays open. In scope because "every handle works" is the entry's aim; own commit `9587be6c`, easy to leave out.

## Checks
- Base: right edge of all handles 807 px at 360, 390 and 440; 0 of 3 reachable. After: 3 of 3 inside the sheet at 18 sizes, and at 13 widths with 200 % text; one row height each time.
- Finger, mouse and arrow keys: right order, focus follows, place announced.
- `lists.mjs` (320 and 390, sample-edge): superset, swap, live workout fine on base; split editor past the screen on base (443 px), fine here through #723. Merge exercises: fine here. Machine weights: not opened.
- Tests: 232 pass in 7 files (popups, sheet, recovery); both new ones red without the fix. Build with typecheck, eslint, prettier pass. merge-order `--pairs`: no conflict.

## Not proven
- A real phone or Safari; text zoom that enlarges letters without rem (Android's own setting): rows with long names could then be higher than others and a drag count places slightly off.
- A 93-letter name still ends in "…" at two lines.
- At 200 % and 320 px the sheet's title lies partly under the close button. #732 changes popup titles for large text; not checked together.
- `extra.mjs`: swiping down on a name or the title closes the sheet, on a handle it does not.
