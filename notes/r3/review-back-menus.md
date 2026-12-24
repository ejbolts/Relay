# Review of A4 back-menus (feature/back-closes-menus, a69ad308)

**Verdict: merge after fixes (two, a few lines each, both in `overlayBack.ts`).** No menu leaked an entry. But in two cases the first Back does nothing you can see, which does not happen on base.

## Must-fix
1. **A finished touch at the side uses up a later Back** (`overlayBack.ts:67-85`). A touch within 40 px of either side that closes a menu is remembered until the next touch, click or scroll. A phone's Back button and a keyboard send no touch, so that Back is swallowed however late it comes. Reproduced at 360x780 with simulated touches:
   - Workout menu open, pull the workout down starting at the left edge, then Back: mine stays on Home (#6 -> #6) and only the second Back moves. Base moves on the first.
   - Exercise menu open, sideways drag from the edge, then Back: `WORKOUT -> WORKOUT -> #dashboard`. Same after a downward drag at the top of the page.
   - Fix: forget it about 1.5 s after `pointerup` or `pointercancel`. A `pointerup` rule alone is not enough if the browser cancels the touch.
2. **Workout details behind the workout's header count as visible** (`overlayBack.ts:29-34`, `box.bottom > 0`). The header covers the top 86 px. With details open and the first exercise scrolled to just under the header, a normal resting place, Back closes the hidden details. The screen does not change (`band.png`); the second Back minimises. This affects every kind of Back. I ran this one on mine only: on base, open details never catch Back.
   - Fix: measure from the bottom of `.live-workout-header`, except for the header's own menu.

Each needs a test. `fix-sketch.diff` does both; the 32 tests in `overlayBack` and `LiveWorkoutSheet` pass with it. I did not try it in a browser.

## Optional
- `ExerciseAddMenu` is the only changed menu without a Back test.
- The pull request should say that "Add note" in the workout menu opens the details, so leaving then takes one more Back.
- A dialog that opens by itself over the exercise menu: Escape probably closes the hidden menu first (read, not run).

## Checked and fine
- **Stuck states:** Back worked at once after choosing items in the exercise, set type and workout menus (not Discard; Edit split leaves the workout), 5 and 6 fast taps, two menus together, removing the exercise from its own menu, reload, and the session ending with a menu open. Strict Mode and error boundaries: read only; effects clean up.
- **Other popups:** emoji, people and help sheets, the photo viewer and full-screen charts are dialogs, which Back already handled. The exercise search list that Back skips is never shown (`browseFirst` is always set). Native selects and date pickers belong to the phone.
- **History:** Forward after Back does nothing harmful. The Start menu as the first action after launch, then Back, still leaves the app, as the builder says (A5).
- **Typed text:** workout notes and weights survive Back and Escape. Text in the exercise note dialog is dropped by Back; this change does not touch how dialogs close, and my base run stopped before it, so I have no comparison.
- **Tap outside:** the same tap also ticks the set under it, on base too, where the menu stayed open. On mine, a tap on the card's header closes the menu and folds the card. Nothing was deleted.
- **Focus:** returns to the button, and typing in a set keeps its field. Tabbing out closes the menu.
- **Installed-app edge swipe (simulated):** full, diagonal, given up, cancelled, vertical, long press and two fingers: menu closes, screen stays, next swipe goes back. Dragging a chart or sideways list from the edge was not run; with nothing open that code path is the same as before.
- **Starting a workout (read, not timed):** each exercise card adds one `toggle` listener and a few refs. Positions are read only with a menu open. I see nothing that could cost noticeable time.
- **Tests:** with the registrations removed, 17 tests fail across 12 files.
- **AppExerciseSwap:** run together, tests took 218 s on base and 219 s on mine; the same 2 of 12 failed on both at load above 60.
- **SharedWorkoutHistory:** run together, the same 1 of 7 failed on both (the reaction picker); whole file 3 min 35 s on mine, 3 min 33 s on base.
- **Rules:** release bullet, eslint and prettier fine; no app code in `mobile/` changed. No merge conflict with the other feature branches; only the notes branch conflicts, as it holds no app code.

Not tested: a real phone, Safari, 200% text, rest timer with a menu.

## Pictures for the pull request (looked at, sample data only)
1. `workout-menus-back-before-360x780.gif` and 2. `workout-menus-back-after-360x780.gif` (captions must say when Back is pressed; nothing on screen shows it)
3. `workout-exercise-menu-back-after-360x780.png`, 4. `...-390x844.png`, 5. `...-440x956.png`
6. `workout-exercise-menu-open-390x844.png`

They stay valid after the fixes. Scripts and output: `/tmp/relay-review/review-back-menus/`.
