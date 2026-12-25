# Review of A14 "Menus that look like one app" (d0c23915), 25 Dec
Notes while testing; pictures and scripts in /tmp/relay-review/rv-menus/. Servers 8377 (after) and 8378 (before).

## So far
- eslint, prettier, tsc: clean. 98 related tests in 9 files pass (60 s limits).
- Survey (320x568, 360, 390, 440, 1440; 100 % and 200 %), opened with a tap low on the screen: at 100 % every menu is inside the screen and every item reachable.
- Merge with #732, #688, back-one-place and finish-says-what-you-did: no conflict; one scroll-padding line, not two.
- The unexplained Body case came back: 41 px under the tab bar at 1440x900, 900 ms after the tap, and "Edit/Delete" at 390x844; the picture taken a moment later shows that menu in place. Measuring now whether it always arrives.
- **The unexplained Body case is explained: the machine, not the app.** At 360x780, 18 of 18 opens (Delete tapped 0 to 700 ms after opening) end 8 to 12 px above the tab bar. On this machine (13 to 40 frames in 3 s) the smooth scroll needs up to 1.26 s, so a measure taken too early shows 41 px "under the bar". (Numbers with x6 slower CPU follow.)
- At 320x568 with 200 % text the Delete question (326 px) is taller than the space between header and tab bar (264 px), so it is lined up at the top and Cancel needs a small scroll by hand (3192 of 3558, so there is room). Not a fault; the same before. With a CPU six times slower at 360x780: also always 8 to 12 px above the bar, after 1.3 to 1.6 s.
- 200 % text in the live workout: the exercise menu (875 px) is taller than the screen; it opens with its top below the header and the page scrolls on by hand. As before.
- (02:41 machine restart; servers started again, everything heavy through heavy.sh.)
- **MUST FIX: a double tap on ⋮ low on the screen removes the exercise.** The page now slides up under the finger, so the second tap lands on the menu's last item. 390x844, live workout, ⋮ 10 px above the foot, second tap on the same spot after 250, 450 and 900 ms: "Remove exercise" pressed 3 of 3 times, no question, no Undo on this branch (that is #688). After 120 ms the menu just closes. It happens where the ⋮ stands in the lowest 45 px of the free area. `double-after.log`; before: see `double-before.log`.
- Finger that scrolls while the menu slides: the slide stops at once, the page follows the finger, the menu closes. No fight.
- With a home bar of 34 px (iPhone) and no rest timer the menu ends 8 px above the edge, so the lower half of "Remove exercise" lies on the home bar (`inset-no-rest.png`).
- Before (8378): 12 of 12 second taps just close the menu. Merged with #688, #732, back-one-place, finish-says (8379): "Remove exercise" still pressed (2 of 3 at the foot), "Machine"/"Reorder exercises" pressed when ⋮ is 60 px higher. #688 at least gives Undo or asks.
- **Tried fix for the double tap:** `WorkoutLoggerScreen.tsx:1907` (dropSecondHalf, the guard #695 brought for the tick): `event.target.closest('.row-complete-button, .movement-overflow > summary, .set-number-cell')`. Building it into /home/user/wt/rv-menus-m to measure.
- **Look, tried in the app (`k1.png`, `k2.png`):** in light the grey card looks dull on the nearly white page; white (`--p-surface-raised`) with the same blue icons, weight 400 and spacing looks lighter and stands out by its shadow, as exercise, Body and split menus did before. Grey icons (c) lose the calm order; weight 500 (d) adds nothing. Dark: fine as it is. 8 items at 44 px (379 px in all): fine, not too tall.
