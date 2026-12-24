# B3. The exercise picker opens sooner and fits small phones

Branch `feature/instant-exercise-picker`, worktree `/home/user/wt/picker`, head `eab1b46a`, pushed normally.

## What changed
1. **Opening and typing (`97342f32`).** The sheet opens with its first 16 rows. The rest follow after 250 ms in a transition, or on the
   first touch, wheel, scroll, key or letter. Rows are a memoised component with stable handlers. Results follow the letters through
   `useDeferredValue`, and the scroll to the top goes with the results.
2. **Layout (`f0c3d50a`).** + sits beside the search, so both filters are whole from 320 px. A row's name has the whole width and its
   details share the next line with the buttons. The tick sits on the icon. "Add 2 exercises" is on one line. The search field is
   named "Search exercises". At very large text the sheet scrolls as a whole.
3. **After the review (`68c0ba23`, `e4b2796b`, `eab1b46a`).** The search field keeps its room beside the keyboard at large text. Each search shows its
   first 16 matches, then the rest. A tap is ignored when its row was not on screen as the finger landed (`useTapOnShownRow.ts`).

Order, headings, counts, machines and favourites are the same. Tab order changes once: + now comes before the two filters.

## Files
`frontend/src/` ExercisePicker.tsx, ExercisePickerRow.tsx (new), useTapOnShownRow.ts (new), exercisePicker.css, ExercisePicker.test.tsx; old picker rules removed from
pulse.css, styles.css, lightMode.css; one bullet in frontend/release.json and docs/RELEASE-NOTES.md after "Neck exercises".

## Timing
4x CPU, timing lane, base and new in turns, 6 rounds each, 24 Dec, medians (range) in ms. **Bold = slower than before.**

| | regular base | regular new | heavy base | heavy new |
| --- | --- | --- | --- | --- |
| Open: first rows | 931 (685-1060) | 693 (492-879) | 1206 (512-1374) | 710 (575-1011) |
| Open: whole list | 1131 (839-1386) | **1724 (1470-2275)** | 1602 (842-2044) | 1574 (1066-2330) |
| First letter: letter shows | 356 (312-480) | 148 (120-192) | 468 (352-560) | 144 (96-368) |
| First letter: visible rows right | 308 (274-451) | **372 (266-528)** | 438 (332-503) | 409 (267-772) |
| First letter: every row | 308 (274-451) | **1003 (814-1052)** | 438 (333-503) | **1096 (862-1546)** |
| Clear: visible rows right | 367 (305-472) | 311 (247-561) | 367 (236-642) | 269 (237-830) |
| Clear: every row | 367 (305-472) | **997 (758-1231)** | 367 (237-642) | **961 (237-1704)** |
| "curl": slowest letter | 388 (328-648) | 184 (160-272) | 464 (352-960) | 264 (160-376) |
| "curl": visible rows right | 581 (472-1019) | 488 (376-575) | 673 (510-1231) | 606 (382-1805) |
| "curl": every row | 1161 (944-1609) | 1069 (923-1483) | 1314 (970-2413) | 1198 (1002-2355) |
| Close | 894 (700-962) | 893 (825-1081) | 852 (798-1300) | 820 (716-1594) |
| Fixed sum (machine speed) | 728 | 781 | 682 | 695 |

- Opening: 26% and 41% sooner. The visible rows after one letter are about even with base, not clearly better. The letter itself shows much sooner.
- Rows below the screen come later: that is the price. The whole list on the regular account takes 0.6 s longer.
- "Visible" means the first 6 rows. The ranges overlap in most lines, so these are directions, not exact gains.
- The build timed differs from the head only in how `useTapOnShownRow.ts` learns that a frame was drawn, tests and one release sentence.
- The earlier runs (`t3-*.log`) had 1043 to 734 and 1139 to 696 ms for opening. 971 to 440 ms is still not shown for this change alone.

## Tapping while the list changes
Real touches 0 to 1,100 ms after a letter or clearing, 4x and 6x (`picker/wronglate2.mjs`, `wronglate3.mjs`: the reviewer's test, also counting ignored taps).

| | base (150 taps, 2 runs) | new (73 taps) |
| --- | --- | --- |
| Chose a row that was not on screen when the finger landed | 84 | 0 |
| Chose the row on screen | 66 | 31 |
| Ignored, would have been another row | 0 | 34 |
| Ignored although the row was right | 0 | 8 |

- **The cost:** of the 39 taps on a row that was right, 8 are lost and need a second tap. Mostly the same row stood there before and after the change; 2 came after the new rows were drawn.
- Base took turns with two earlier versions of the guard, not with the final one. The script, words, delays and slowdowns were the same.
- Right after opening (30 taps each, 0 to 450 ms, 4x): new chose no other row and ignored 6, all within 62 ms of the rows appearing. Base chose another row in 5.
- I tried two other ways to learn when rows are drawn. A second animation frame was worse (1 wrong of 79, 13 good taps lost), so it is not used.
- iOS may stamp a touch when it is handled, not when it lands. Then only a list that changes between touch and lift is caught. Not tested.

## Checks
| Check | Result |
| --- | --- |
| `npx tsc -b` | exit 0 |
| prettier, eslint on changed files | passed |
| Vitest on the head: ExercisePicker (30), AppMachinePhotos, appStyles, releaseMetadata, ReleaseAnnouncement | 75 passed |
| Five deliberate breaks of the final tap guard | each fails a test (one needed a new test, added) |
| Keyboard open, letters that fit in the search (before, after the fix) | 360 px: 200% 0.4, 4.7; 130% 6.8, 7.9. 320 px: 200% none, 2.6 |
| `git merge-tree` with #676 (5cf9818a) and with origin/develop | clean |
| Real browser 360x780: focus, Tab, Space, Escape, add two, superset, swap, create from search, filters | all work, no console problems; same headings and order as base |
| Cardio workout (sample-new): add Running, before the review fixes | works |
| Widths 320 to 440, 568x320, 1024, 1440; dark; 200% text | looked at, nothing cut |
| wrap-check regular, before the review fixes (they change only the keyboard layout), 320/344/360 | 12 fixed, 3 at fewer widths, **4 new** (below) |
| wrap-check sample-edge, six widths, earlier build | 0 new; 143 of its 157 findings are on screens the baseline never visited, so it cannot say if they are new |
| Tick and add set, before the review fixes, 4x, lane, 4 rounds in turns, 16 samples each (`picker/tickadd.mjs`) | unchanged: tick 388 / 376 ms, add set 305 / 315 (base / new); fixed sum 754 / 709 |

**The 4 "new" wraps.** Two are mine and intended: the date alone on its line in the picker and its search, because items no longer split.
Two are outside this change: plate calculator "10" and week strip "Lower".

## Pictures
`/tmp/relay-review/media/picker/`: 30 PNG and 2 GIF, before and after, sample data, all taken 24 Dec. Both GIFs were recorded again on the final code. No still picture changed.

## What a reviewer should attack
- **Ignored taps.** Is losing 8 of 39 good taps during a change the right trade against 84 wrong rows in 150? A tap on a list that is still is not affected.
- A fast flick right after opening on a real phone. Only emulated touch was tried.
- 200% text on a real iPhone: the sheet scrolls instead of the list.
- The first timer and the first touch arriving together (`allRowsAskedRef`).

## Gaps
- bench.mjs itself stopped with an error in all four turns, on base and on mine: its touch on "Start workout" misses while Home is still
  moving. It left 1 or 2 samples (add set 295 base, 587 new), so I measured again with its own `tap()` and a start that cannot miss.
- No real phone or screen reader. The on-screen keyboard was only imitated by a shorter window.
- The wrap tool's "picker selected" state never opens (wrong selector, also in the baseline); I checked it with my own pictures.
- Not done, both optional in the review: the empty strip beside the buttons of machine rows up to 350 px, and 67-letter names taking 4 lines.

## For the lead
- CHANGES.md B3 says "less than half the time" and "971 to about 440". Not true for this change alone (26% and 41% sooner). With the other speed changes
  it opened in 501 and 329 ms, but plain base and the full set were never timed in the same turns, so do not promise a half yet.
- A6 must keep the lightMode.css colour rule for `.exercise-option-tags em`.
- `wrap-screens.mjs` near line 990 looks for "Add selected"; it is now "Add 2 exercises".
- `feature/app-review-working-notes` conflicts with this branch in the picker files (it carries an older copy).

## PR text
**What changed and why.** Add exercise drew about 100 rows before anything showed, and every letter drew them again. Opening and each search now start with
16 rows and add the rest a moment later, and letters no longer wait for the results. A tap while the list was changing could choose a
row that had just moved under the finger; such a tap is now ignored. On small phones the filters were cut ("Body par", "Equipme"), "Add selected
exercises 2" broke over two lines and details started with a dot. The filters now share a row, names use the whole width and the button says
"Add 2 exercises".

On sample data at 4x CPU slowdown, medians of 6 rounds on two accounts:

| | before | after |
| --- | --- | --- |
| First rows after opening | 931 and 1206 ms | 693 and 710 ms |
| A letter shows | 356 and 468 ms | 148 and 144 ms |
| Visible rows match that letter | 308 and 438 ms | 372 and 409 ms |
| Whole list after opening | 1131 and 1602 ms | 1724 and 1574 ms |

Rows below the screen arrive later than before. In real touches made while the list was changing, another row was chosen in 84 of 150
before and 0 of 73 after.

**How it was verified and how to try it.** Related tests, typecheck and lint pass. Checked in a browser at 320 to 1440 px, in dark mode, at 200% text and with a
shortened window in place of the keyboard. To try it: start a workout, tap Add exercise, type "curl" quickly, choose two rows, add them.

**Risks.** A tap made while the results change can be ignored and needs a second tap (8 of the 39 taps that were on the right row). + now comes before
the filters in the Tab order. No real phone or screen reader was used.

**Android and iOS.** Suggestion, not tested on Android/iOS: the native picker has its own layout and is unchanged.

Platforms: web
