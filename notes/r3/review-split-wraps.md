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

---
# Second look (24 Dec, from 19:57 UTC), head c8e9af5a

**Verdict: merge after two small fixes** (both new since the first review). All four points of the first review are fixed.
1. **[should fix] Weekly volume: a smaller number can have the longer bar** (details and trial below). From 380 px a number column of
   fixed width makes all bars equal. Below 380, tried: number beside the mark, bar on a line of its own: 9 sets 57 px, 10.5 sets 66 px in the first
   column; the first day then starts at 570 px instead of 534 (base 546). Bars of the third column are still shorter than those of the first (61 against
   101 px at 320). Picture: review-split-wraps/l2/s7.png, third and fourth phone.
2. **[should fix] Release bullet:** conflicts with #718, same place in both files. One of the two has to move.
3. **[optional] PR text:** base "57" swings between 57 and 68 from run to run; "from about 60 to 13" is safe. 67 to 2 targets, 13 and the card heights are right;
   the taller cards end just below 387 px, not at 387.
4. **Old, not from this change:** at 200 % text and 320 or 360 px the title "Edit split" runs under "Save"; after a move by button the focus falls to the page.
   "Your split" is on one line at 320 px, on two at 320 px with 125 % text.

Not tested in this look: a real phone or Safari; the Settings pop-ups and the exercise page; drag (the split editor has none).

## Notes from the run
Work folder /tmp/relay-review/review-split-wraps/ (look2-*.mjs, l2/ pictures); servers 8283 = new build, 8284 = base. Findings below as they come.
- Point 1 (remove/arrow), sample-regular light 100 %, 320/360/390: FIXED. 4 px gap, both 44 high, not one point of the pill hits the cross.
- Moves at 320 with taps: exercise "Move later" and day later/earlier do the right thing; menu on screen, rows 46 px. Drag does not exist in the split editor (neither build). After a day move the focus falls to BODY: compare with base.
- NEW in c8e9af5a [should fix] Weekly volume, three across: number and bar now share a line, so a bar's length depends on the number's width. sample-regular, 320 px: 9 sets (Mid / Upper Back) = 38 px, 10.5 sets (Triceps, same column) = 32 px, 9 sets in the third column = 15 px. At 390: 41 against 35; at 440: 50 against 46. On the base every bar has one length and 9 sets is 69 px everywhere (320), 10.5 is 80. Less looks like more, at every width. `splitVolume.css` .split-volume-row (areas "mark track value"). Pictures l2/z1.png. Trial of a fixed number column next.
- Cards, 5 on the open day, sample-regular: 320 px 691 new / 690 base in total; 390: 595 / 621; no name on two lines (base 4 at 320, 1 at 390); stepper never drops; muscles 8 px or more above the divider (320, 360, 390, 440, dark). First day starts at 534 / 546 px: as the builder says.
- Focus falls to BODY after a move on the base too: old.
- Merge check of c8e9af5a with the 44 open pull request branches: one conflict, #718 `feature/merge-stays-editable` (8384bc13): its release bullet moved at 17:31 to the same place, after "Imported training" (release.json and RELEASE-NOTES.md, nothing else). Whoever merges second moves its bullet. A9 and A17 are clean with #718.
- Trial for the bars: number column of fixed width (`min-width: 4ch`): from 380 px all bars equal (50 px at 390, 66 at 440), 10.5 longer than 9 again. Below 380 it does not work: third column's bar 4 px at 320, 18 at 360. There the bar needs its own line, or two columns.
- sample-edge 100 % dark (320/360/390/440) and 200 % light (same widths): pill and cross apart, stepper stays, muscles 8 px or more above the divider, nothing off the screen or cut. Vitest, normal limit, load 74: 5 files, 65 tests pass (RoutinePanel, RoutineExerciseSearch, SplitVolumeChart, TrainingSplitEditor, WorkoutTypeExercisesEditor).
- Next: q3.log (long types and names with real taps, 200 % dark, moves; card heights over all days), then the wrap check in q-look2.log.
- Point 2 FIXED: 125 % at 320/330/390 and 200 % at 320/360/390 (dark) no stepper drops, "?" and menu stay beside the muscles (l2/s3.png). Point 4 FIXED (8 px or more everywhere).
- 200 % text, 320 and 360: the title "Edit split" runs under "Save" (l2/s3.png). Old or new: q4.log, base run.
- Wrap check, own run, new build, both accounts, six widths, all 8 split states each, nothing missed (tool c3d97854): 13 wrapped or cut + 2 small targets = the PR text. 11 of the 13 are sample-edge's long names. l2/wrap-new/wrap.json. Base run under way (l2/wrap-base).
- Points already in: Prettier clean, release bullet the same in both files.
- Base run: 67 small targets (as claimed) and 68 wrapped or cut (claimed 57; 60 this morning). Compared entry by entry with the builder's w15 files: on the base the "own rep range" state scrolls sideways, and the check reports that either as one scroll or as each cut button; plus one name on three lines. So the base number swings between 57 and 68; the new build gives the same 13 both times. [optional] PR text: "from about 60 to 13".
- Longest workout type ("Posterior chain & accessories, slow day") + second type + 92-letter exercise, sample-edge, 100 % light and 200 % dark: real taps 12, 8, 4 and 1 px inside the second pill never remove, a tap 3 px inside the cross removes, at 320/360/390 (and 440 at 100 %). Nothing off the screen, no stepper dropped. Move by menu and by day arrows right at 320, also at 200 % dark.
- Card heights over all 24 cards (sample-regular), new against base, each: 320 +11.8, 360 +14.0, 380 +16.0, 387 and 390 +0.3 px; names on two lines 0 against 13/7/3/1/1. Claim "11 to 16 px at 320 to 387" right, except that 387 already has the lower card.
