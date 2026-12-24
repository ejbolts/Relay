# Review of A18 · The split editor and Settings stay in one piece

**Verdict: merge after fixes** (1 and 2 in the code, 3 in the pull request text). Large gain, small fixes.

Branch `feature/split-editor-in-one-piece`, head `7125ef1b`, built by me. Compared with the base `6b2d36a1`; diff read against `origin/feature/keep-unsaved-split`. No code changed.

## Best pictures
In `/tmp/relay-review/media/split-wraps/`, before and after:
1. `split-editor-day-*-edge-360x780.png`
2. `settings-data-*-edge-320x568.png`
3. `split-volume-sheet-*-360x780.png`

Mine in `/tmp/relay-review/review-split-wraps/`: `c3.png` (long type), `c1.png` and `c2.png` (ordinary account), `c17.png` (Your splits), `pics/pill-after-390.png` (point 1), `c8.png` (point 2).

## Must fix
1. **A press on the second workout type's arrow removes that type.** Its remove button lies over the right 8 px of the pill, half of the arrow. At 390 px, presses 4 and 8 px inside the pill both turned two types into one, without a question. On the base, a press 4 px inside does not remove it. Exercises stay, and nothing is saved until Save. `routines.css`, `.routine-day-extra-remove` (`margin-left: -8px`). Tried and works: `position: relative; z-index: 1` on the pill. The cross still removes.

## Should fix
2. **From about 115 % text at 320 px every exercise card falls apart.** The set stepper drops to its own row, 3 px short at 115 % and 6 px at 125 %. At 125 % "?" and the menu get a row too, and the open day grows from 1011 to 1358 px. On the base nothing drops. From 330 px the stepper stays; from 360 px all is well. `routines.css`, `.routine-exercise-plan` and `.routine-exercise-detail`.
3. **Pull request text.**
   - "127 findings to 19" counts small touch targets too. Wrapping alone is 60 to 17 in the builder's logs, 67 to 13 in mine.
   - Missing: the first day starts 76 px lower at every width (84 at 320), mostly because the volume rows went from 38 to 44 px.
4. **Muscles sit 2 px above the divider** (8 on the base) at 320 px, where Overhead Press needs three lines. A long name does the same at 390 and 440. The wrap check does not report it.

## Optional
5. With three types the move buttons take a row alone. `display: contents` on `.routine-day-types` saved that row at 412 and 440 in a trial, not at 390 and below.
6. "Your split" in Settings breaks beside a long split name at 320 (as on the base) and at 125 % up to 390, although the new rule means to prevent it.
7. The comment says a long type "ends in …"; it is cut mid-letter, as on the base.

## The page crash
Most likely memory, not the build. It came at about 11:46, when free memory was at its lowest for that hour (1,620 to 2,050 MB, load 71). Two full repeats passed all 8 screens at six widths; a third passed 5 screens at load 60 and ended at my own time limit.

## Checked and fine
- **Wrap check, my runs, six widths, two accounts:** Settings 37 to 30, nothing new. Of the builder's seven new split findings I saw five, as described. The two long names in the search list did not come up.
- **Main fault:** on the base 24 to 30 controls are cut off at 320 and 360 with `sample-edge`. New build: none at 320 to 1440, also with three types, 23 days, the longest names, cardio, and 125 % dark.
- **Touch areas,** point by point: 44 px, except the date field (42 high).
- **A9:** seven kinds of change all ask "Discard changes?"; Keep editing, Escape, Discard and Save are right (360 dark). Without a change nothing is asked.
- **Neighbours,** also at 125 %: Your splits, volume sheet, Settings, Profile edit, Delete account. Machine sheet at 100 %. Button labels stay on one line. The last card's menu is on screen and on top.
- **Tests:** 177 in 12 files pass; Prettier clean.
- **Conflicts:** none with 51 local branches or the 34 open pull requests, except the working notes.
- **Not there, before or after:** drag to reorder and supersets in the split editor.

## As a designer
Clearly better from 390 px, in Settings, and wherever a type is long. At 320 to 380 it is a trade: whole names and muscles for cards up to 15 px taller.

## Not tested
A real phone or Safari. Without `field-sizing` (simulated) nothing is cut, but one long type makes every picker wide. The exercise page and Settings pop-ups were not compared by me.
