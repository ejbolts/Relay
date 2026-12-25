# Review of D24, feature/reorder-handles-on-screen at 83c4e843 (independent reviewer, 25 Dec 08:40 UTC)

Tools and pictures: /tmp/relay-review/review-d24/ (attack.mjs, more.mjs, logs, sheet1.png). Servers 8541 (branch), 8542 (relay-base).

**Verdict: merge after two one-line fixes (texts only, no code).**

## Findings
1. **should-fix, release note** (docs/RELEASE-NOTES.md:36, frontend/release.json): "Reorder exercises in an exercise's menu replaces Move earlier and Move later". The split editor's exercise menu still has exactly these two (RoutineMovementList.tsx:265 and 276), so the sentence is wrong there. And "to any place" does not hold for long workouts: the sheet does not scroll while you drag, so with 30 exercises at 390 x 844 the first one got to place 13 at most in one go. Suggested: "**Reordering exercises:** During a workout, an exercise's menu has Reorder exercises instead of Move earlier and Move later: drag each exercise by its handle. Long names take two lines."
2. **should-fix, repo rule** (AGENTS.md "Web and mobile parity"; mobile/PARITY.md:47 already describes this sheet): the web now shows long names on two lines, the native list cuts them after one (mobile/src/features/workout/ReorderSheet.tsx, `numberOfLines={1}`). The branch adds no PARITY line; the pull request says "Platforms: web". Add half a sentence at line 47 and "web (mobile gap recorded in mobile/PARITY.md)".
3. optional: if only the letters grow and rem does not (text-only zoom), rows with two lines get higher than the others (50.8 against 46 px at 1.3 times, 77 against 46 at 2 times) and the drag counts places in rows of the first one's height. On base rows stayed equal. The builder says so in his notes, not in the pull request.
4. optional, on base too: no scrolling while dragging, and a list that scrolls during a drag (mouse wheel) leaves the row that far from the pointer (208 px measured). After 12 x arrow down in a list of 30 the moved row with the focus is below the visible part.
5. optional, on base too: at 320 and 360 px with 200 % text the title lies 68 / 28 px under the close button (#732 changes titles, not checked together).

## New in 1.5.0?
Yes. v1.4.2 (and origin/main) has no reorder sheet; its live workout menu has Move earlier / Move later (App.tsx:7452, 7465). The sheet came with 54d5f22f on 15 December, after 1.4.2 (13 December). 1.5.0's notes did not mention it.

## The line in useSheetDismiss.ts (every sheet)
- `data-reorder-key` exists in one file only, ExerciseReorderSheet.tsx:142. No open branch touches the hook, the sheet or its styles. The early return comes after `reset()`, so a running swipe is still dropped.
- Reorder sheet, 30 exercises, two supersets, branch against base: title, grab bar, a name (list at top), tap beside, Escape, Back: all close, Back stays in the workout. A finger on a name in the scrolled list scrolls and does not close. Also right after a handle drag: title swipe, tap beside, close button work at the first try.
- Drags on a handle: slow, flick, 800 px down off the sheet, 900 px up off the sheet, in the scrolled list: right place, sheet does not move (0 px). On base the three downward ones close it.
- Two fingers: second one pulls a name; two handles at once; title first and then a handle: sheet stays, only the first handle's row moves, same as base. Touch cancelled and Escape in the middle of a drag: order unchanged, nothing left hanging.
- Mouse at 1440 px: drag, up and out beside the sheet, down and out, plain click on a handle, then one click beside: right. Reduced motion: fine.
- Other sheets of the live workout on the branch: Swap exercise, Group as superset, Machine (tall), Select exercise (tall): title, grab bar, beside, Escape and Back each close them. The app's other sheets not opened one by one: they use the same hook and hold no such handle.
- The split editor has no drag of its own in a sheet (menu with Move earlier / later); the set handles (SetDragHandle.tsx) and Home's handles are not inside a sheet.

## Layout
Handles inside the sheet and 44 px wide or more at 320, 360, 390 px at 130 % and 200 %, with 30 ordinary names and with sample-edge's longest; one row height each time. Base: right edge at 1048 to 1610 px.

## Tests
Real: without the hook's line the finger test fails ('follows' instead of 'stays'), without the style sheet both style tests fail. 16 of 16 pass in 4 files with it.

## Merging
merge-order --pairs: no conflicting pair, whole order merges.

## Not tested
Safari, a real phone, real text-only zoom (simulated by enlarging the names), the sheet while editing a saved workout. The builder's number of 232 tests not repeated.
