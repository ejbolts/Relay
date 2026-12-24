# Review of A18 · The split editor and Settings stay in one piece

**Verdict: none yet. Paused at the coordinator's request (usage limit), unfinished.** Leaning towards **merge after fixes**; one open question (a browser crash, point 1) can still change that.

Branch `feature/split-editor-in-one-piece`, head `7125ef1b`, built by me from that head. Compared with `/home/user/relay-base`, and the diff read against `origin/feature/keep-unsaved-split`. No code changed. My servers (8283, 8284) are stopped.

## Found so far
1. **Open: the browser page crashed once on the new build.** The wrap check on `sample-edge`, screen group `split`, ended with "page.evaluate: Target crashed". The base run and `sample-regular` passed. The machine was at load 60, so this may be memory. The repeat got through the editor, the exercise menu and the rep range at all six widths without a crash; then I stopped it for the pause. Muscle volume, add exercise, all splits and use split are still unrepeated. Must be repeated before a verdict.
2. **Should fix: at 125 % text and 320 px every exercise card falls apart.** The set stepper drops to a row of its own in 5 of 5 cards, and "?" and the menu to another. The open day grows from 1011 to 1358 px. On the base nothing drops. At 340 px "?" and the menu still get their own row (1011 to 1091 px). From 360 px the day is shorter than on the base. The builder swept 100, 150 and 200 %, not 125 %. `routines.css`, `.routine-exercise-plan` and `.routine-exercise-detail`.
3. **Should fix, pull request text: the page above the first day is 76 px taller at every phone width** (84 at 320), because each volume row went from 38 to 44 px and the name and date fields grew. "Cycle" starts 597 px into the editor instead of 521. The text says "From 388 px the height is the same as before"; that is true of the cards only.
4. **Should fix, pull request text: "127 findings to 19" is not wrapping alone.** The builder's own logs show 67 of the 127 and 2 of the 19 are small touch targets. Wrapping alone is 60 to 17.
5. **Should fix, small: the day's move buttons waste a row.** With two or three short types at 390 and 440 they stand alone on a row although the row with "+" has room. With a long first type at 390, "+" also stands alone. Idea, not tried: `display: contents` on `.routine-day-types`.
6. **Should fix, small: muscles touch the line below them.** Overhead Press at 320 px has its muscles on three lines, 2 px above the divider (8 on the base). The same look with a very long name at 390 and 440. The wrap check does not report these three lines, so its count misses them.
7. **Optional:** the comment in `routines.css` says a long type "ends in …"; in Chromium it is cut mid-letter, as on the base. Without `field-sizing` (simulated; which phones lack it was not checked) one long type in the account makes every day's picker wide and moves the buttons to a second row. Still better than the base.

## Checked and fine
- **Wrap check today, six widths, both accounts:** Settings 37 to 30, nothing new, as the builder says. Split, base 67. Split, new build: only `sample-regular` finished, 7 findings, 5 of them new: "Mid / Upper Back" at 320 in four places, and the week button's blank edge. All are in the builder's list of seven. The other two, the long names on `sample-edge`, are not confirmed yet.
- **Main fault:** on the base with `sample-edge`, 24 to 30 controls are cut off at 320 and 360. New build: none at 320, 360, 390, 440 and 1440, also with the longest type and with three types.
- **Stress:** 23 days, the longest exercise names, a cardio exercise, 100 % light and 125 % dark: nothing cut off, no sideways scroll, no text over the "?".
- **Conflicts:** none with the local feature branches except the working notes. Three older remote branches conflict in files A18 does not own. The open pull request list could not be read.
- **Not in the split editor on either build:** drag to reorder (it has arrow and menu moves) and supersets. Nothing to test there.
- **Looks:** clearly better at 390 and 440, and for long types at every width. At 320 and 360 it is a trade: whole names and muscles for taller cards.

## Not done
- The crash repeat and the `sample-edge` split count on the new build.
- Touch areas point by point. Look hard at the button that removes a second type: it now overlaps the pill's right edge by 8 px, so a press there may remove the type (read in the CSS, not tried).
- A9's "Discard changes?" in the changed editor.
- Profile buttons, delete account, machine sheet, exercise page, the workout type editor, Your splits and the volume sheet; Settings in pictures; dark at 100 %; keyboard focus; Settings pop-ups count.
- Related tests were not run by me.

## How to go on
Scripts are in `/tmp/relay-review/review-split-wraps/`. The build is current. Start `serve.sh 8283 /home/user/wt/split-wraps` and `serve.sh 8284 /home/user/relay-base`, then one at a time:
1. `wrap-check.mjs --port 8283 --jobs 1 --accounts sample-edge --screens split --widths 320,344,360,390,412,440 --out w-after-split-edge`. If it crashes again, try the same on 8284.
2. `node touch.mjs 8283 after sample-regular 320,360,390,440`, then 8284.
3. `node a9.mjs 8283 390`, then `360 dark`. It saves a split and puts it back.
4. `node others.mjs 8283 after sample-edge 320,360,390,440,1440`, then 8284 `before`.
Steps 2 to 4 are written but have never run, so expect small script errors.

## Pictures so far
In `/tmp/relay-review/review-split-wraps/`: `c3.png` (long type, base at 360 beside new at 320 to 440), `c1.png` and `c2.png` (ordinary account, base and new), `c8.png` (125 % dark, point 2), `c6.png` (three types, point 5). The final list of best pictures follows with the verdict.
