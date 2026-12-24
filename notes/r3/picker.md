# B3. The exercise picker opens sooner and fits small phones

Branch `feature/instant-exercise-picker`, worktree `/home/user/wt/picker`, head `f0c3d50a` (2 commits on develop 6b2d36a1).
`origin/feature/instant-exercise-picker` still holds the old WIP commit `bb6d8c2b`, which I amended: it needs a force-push.

## What changed
1. **Opening and typing (`97342f32`).** The sheet opens with its first 16 rows. The rest follow after 250 ms in a transition, or on the
   first touch, wheel, scroll, key or letter. Rows are a memoised component with stable handlers. Results follow the letters through
   `useDeferredValue`, and the scroll to the top goes with the results.
2. **Layout (`f0c3d50a`).** + sits beside the search, so both filters are whole from 320 px. A row's name has the whole width and its
   details share the next line with the buttons. The tick sits on the icon. "Add 2 exercises" is on one line. The search field is
   named "Search exercises". At very large text the sheet scrolls as a whole.

Order, headings, counts, machines and favourites are the same. Tab order changes once: + now comes before the two filters.

## Files
`frontend/src/` ExercisePicker.tsx, ExercisePickerRow.tsx (new), exercisePicker.css, ExercisePicker.test.tsx; old picker rules removed from
pulse.css, styles.css, lightMode.css; one bullet in frontend/release.json and docs/RELEASE-NOTES.md after "Neck exercises".

## Timing (4x CPU, timing lane, base and final in turns, 6 rounds each, 24 Dec, medians in ms)
| | regular base | regular new | heavy base | heavy new |
| --- | --- | --- | --- | --- |
| Open: first rows on screen | 1043 | 734 | 1139 | 696 |
| Open: whole list on screen | 1286 | **1838** | 1520 | 1515 |
| Open: longest task | 680 | 520 | 709 | 485 |
| First letter shows | 568 | 144 | 400 | 132 |
| First letter: results settled | 541 | **610** | 379 | **586** |
| "curl": slowest letter | 460 | 176 | 424 | 248 |
| "curl": results settled | 1443 | 847 | 1329 | 750 |
| Close | 911 | 816 | 992 | 914 |
| Fixed sum (machine speed) | 650 | 861 | 715 | 792 |

- **Bold = later than before.** The whole list (regular) and the results of a single first letter arrive later. That is the price.
- The machine was shared (load 28 to 57) and ranges are wide: first rows, regular, 804-1632 against 367-1158. The fixed sum was slower in
  the new build's turns, so the two sides were not measured under equal conditions. Read these as "about a third", not to the ms.
- **The target 971 to 440 ms is not met by this change alone.** That figure included B2 and B4. With the other proposed speed changes on
  both sides (3 rounds each), my part takes first rows from 830 to 501 (regular) and 892 to 329 (heavy).
- Transition or urgent drawing on the first touch (3 rounds): opening 859 / 722 regular, 1369 / 1174 heavy, within the noise. A tap right after opening
  was chosen after 777 ms (transition), 1417 (urgent), 947 (base), 4 rounds. Transition kept.
- Flick right after opening: never held at the end of the 16 rows in 4 rounds.

## Checks
| Check | Result |
| --- | --- |
| `npx tsc -b` | exit 0 |
| prettier, eslint on changed files | passed |
| Vitest: ExercisePicker, appStyles, releaseMetadata on the final files | 29 passed |
| Vitest: 10 files incl. all release tests (before the last CSS comment and property order edit) | 74 passed |
| Vitest: AppMachinePhotos, WorkoutCalendar with the two above (before the last CSS edits; no TypeScript changed since) | 80 passed |
| `git merge-tree` with #676 (5cf9818a) and with origin/develop | clean |
| Real browser 360x780: focus, Tab, Space, Escape, add two, superset, swap, create from search, filters | all work, no console problems; same headings and order as base |
| Cardio workout (sample-new): add Running | works |
| Widths 320 to 440, 568x320, 1024, 1440; dark; 200% text | looked at, nothing cut |
| wrap-check regular, final build, 320/344/360 | 12 fixed, 3 at fewer widths, **4 new** (below) |
| wrap-check sample-edge, six widths, earlier build | 0 new; 143 of its 157 findings are on screens the baseline never visited, so it cannot say if they are new |
| Tick and add set, 4x, lane, 4 rounds in turns, 16 samples each (`picker/tickadd.mjs`) | unchanged: tick 388 / 376 ms, add set 305 / 315 (base / new); fixed sum 754 / 709 |

**The 4 "new" wraps.** Two are mine and intended: the date alone on its line in the picker and its search, because items no longer split.
Two are outside this change: plate calculator "10" and week strip "Lower".

## Pictures
`/tmp/relay-review/media/picker/`: 30 PNG and 2 GIF, before and after, sample data, all taken 24 Dec.

## What a reviewer should attack
- **A tap just after changing the search** picks the row on screen, which can still be from the previous search for a moment. The row
  touched is always the row chosen (`/tmp/relay-review/picker/chosen.mjs`). Base has no such moment.
- A fast flick right after opening on a real phone. Only emulated touch was tried.
- 200% text on a real iPhone: the sheet scrolls instead of the list.
- The first timer and the first touch arriving together (`allRowsAskedRef`).

## Gaps
- bench.mjs itself stopped with an error in all four turns, on base and on mine: its touch on "Start workout" misses while Home is still
  moving. It left 1 or 2 samples (add set 295 base, 587 new), so I measured again with its own `tap()` and a start that cannot miss.
- No real phone or screen reader. The on-screen keyboard was only imitated by a shorter window.
- The wrap tool's "picker selected" state never opens (wrong selector, also in the baseline); I checked it with my own pictures.
- The timing builds predate a last CSS edit for phones up to 350 px; the timings ran at 390 px and the TypeScript is the same.

## For the lead
- CHANGES.md B3 says "less than half the time" and "971 to about 440". Not true for this change alone (about a third). With the other speed changes
  it opened in 501 and 329 ms, but plain base and the full set were never timed in the same turns, so do not promise a half yet.
- A6 must keep the lightMode.css colour rule for `.exercise-option-tags em`.
- `wrap-screens.mjs` near line 990 looks for "Add selected"; it is now "Add 2 exercises".
- `feature/app-review-working-notes` conflicts with this branch in the picker files (it carries an older copy).

## PR text
**What changed and why.** Add exercise drew about 100 rows before anything showed, and every letter drew them again. The sheet now opens with
the first 16 rows and adds the rest a moment later, and letters no longer wait for the results. On small phones the filters were cut
("Body par", "Equipme"), "Add selected exercises 2" broke over two lines and details started with a dot. The filters now have the row to
themselves, names use the whole width and the button says "Add 2 exercises".

On sample data at 4x CPU slowdown, medians of 6 rounds: first rows 1043 to 734 ms and 1139 to 696 ms (two accounts), first letter 568 to
144 ms and 400 to 132 ms. The complete list can arrive later than before (1286 to 1838 ms on one account). The test machine was busy, so
treat these as approximate.

**How it was verified and how to try it.** Related tests, typecheck and lint pass. Checked in a browser at 320 to 1440 px, dark, and 200% text. To
try it: start a workout, tap Add exercise, type "curl" quickly, choose two rows, add them.

**Risks.** For a moment after a letter the list still shows the previous results, and a tap chooses the row that is showing. + now
comes before the filters in the Tab order. No real phone was used.

**Android and iOS.** Suggestion, not tested on Android/iOS: the native picker has its own layout and is unchanged.

Platforms: web
