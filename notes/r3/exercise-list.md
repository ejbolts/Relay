# A7: an exercise list that reads in one glance

Branch `feature/exercise-list-one-glance`, folder `/home/user/wt/exercise-list`, pushed. Base `develop` 6b2d36a1.

## What changed
- **A new row in Training > Exercises.** The name gets the full width of the first line, with "?" right after it. Below it: muscle and
  equipment, then the date on a line of its own. The number, its change and the chart stand beside those two lines.
- **Nothing splits inside a date or a number.** Names break only between words, evenly over two lines. Muscle and equipment break after the
  dot; only a part longer than 16 characters ("Outdoor / Treadmill", or typed equipment) may also break at its own spaces.
- **Lift names longer than two lines end in "…".** The "?" beside them opens the full name. The exercise's own page does not: its title cuts
  long names after one line, as before. Cardio has no "?", so its names are never cut.
- **Exercises never trained** take two lines ("Chest · Barbell · Not trained").
- **Large text** (browser text from about 106% at 320 px, 130% at 390 and 145% at 440, or a screen under 304 px): number and chart go under the words, and the
  tile with initials (decoration, hidden from screen readers) is left out there.
- **A date from an earlier year shows month and year** ("Mar 2025"). This is `formatLastDone`, which the exercise picker and the native app's
  own list already use; the web list was the odd one out. **Not in the entry in CHANGES.md: a small extra to accept or refuse.**
- **List options:** "Merge exercises" stays on one line and gets its own row when it does not fit (wrapping problem 31). **Also a small extra.**
- Search, filters, sorting and paging are untouched. An empty chart no longer reserves a column.

Files: `frontend/src/ExerciseLibraryList.tsx`, `frontend/src/exerciseList.css`, `frontend/src/ExerciseLibraryList.test.tsx`,
`frontend/release.json`, `docs/RELEASE-NOTES.md`, `mobile/PARITY.md` (one line; no other file under `mobile/`).

## The layouts compared
Same data, 844 px high, first 10 rows. "Chosen" is the third layout from the entry. "Other" is the best of the earlier two, tidied: name,
chart and number on the first line, one grey line below. It was tried by swapping the style sheet on the real screen, not as a second build.
Cells: average row height in px / whole rows on screen / names on two or more lines.

| Account | Width | Before | Other | **Chosen** |
| --- | --- | --- | --- | --- |
| regular (3 months, kg) | 320 | 118 / 4 / 8 | 80 / 6 / 8 | **72 / 7 / 0** |
| | 360 | 83 / 6 / 2 | 64 / 8 / 3 | **69 / 7 / 0** |
| | 390 | 83 / 6 / 2 | 63 / 8 / 2 | **69 / 7 / 0** |
| | 440 | 77 / 6 / 0 | 61 / 8 / 0 | **69 / 7 / 0** |
| heavy (5 years) | 320 | 119 / 4 / 8 | 76 / 6 / 7 | **72 / 7 / 0** |
| | 390 | 88 / 6 / 4 | 64 / 8 / 3 | **69 / 7 / 0** |
| edge (long names, lb) | 320 | 162 / 2 / 7 | 103 / 3 / 6 | **77 / 6 / 3** |
| | 390 | 110 / 3 / 3 | 78 / 5 / 3 | **74 / 6 / 3** |
| new (nothing trained) | 320 | 148 / 3 / 10 | 65 / 7 / 1 | **63 / 8 / 0** |
| | 390 | 100 / 4 / 6 | 57 / 9 / 0 | **57 / 9 / 0** |

**Why the third:** in these ten rows every catalogue name stays on one line; the other layout still broke 2 to 8 of 10 at 320 to 390 px. (Over
the whole catalogue some long names take two lines at 320 and 360 in the third too, see below.) **What it costs:** for accounts with a
history the other layout has rows 2 to 9 px lower at 360 to 440 px, up to one more row on the screen. In the other layout long names also had no two-line
limit, so its "edge" heights would shrink a little with one. A two-line variant (number on the name's line, change beside the grey line) was
dropped early: its grey line went to three lines for 6 of 10 rows at 320.

## Checks and results
| Check | Result |
| --- | --- |
| Whole rows on screen, 360x780 / 390x844 / 440x956, regular | 5 → 6, 6 → 7, 8 → 9 |
| All pages of heavy (101 exercises) and edge (104) at 320, 360, 390, 440 | no split date or unit, nothing outside its row, no sideways scroll. Catalogue names: one line at 390 and 440, 2 on two lines at 360, 10 at 320, never a lone short word |
| 1 exercise; 200 exercises (copies of real ones added to the server's answer) at 320, 390, 440 | one long-named exercise: 87 px; 200: the same row heights as heavy in the table. Nothing outside its row, no sideways scroll |
| Every width 320 to 440 in tens, plus 344, 375, 412 (edge, new) | no split date or unit |
| 14 sizes from 320x568 to 1440x900, with 844x390 among them (heavy, first 10 rows) | no name on two lines, no sideways scroll |
| Invented worst numbers ("≈ 2,721.7 lb", "−1251.8 lb") at 320 and 390 | fit, in one piece; no word broken |
| Browser text 200%, average row, regular 320 / 390 | 619 → 255, 619 → 237 px. Before, names stood one letter per line |
| Browser text 150%, 320 / 390 / 440 | 459 → 170 px at all three. Before: one letter per line as well |
| Dark, glass effect off, page of 50 | looked at (dark, glass off); 50 rows measured |
| "?" | 44x44, inside its own row, opens the popup; the name and the number open the exercise (checked under six names at 390) |
| Keyboard | Tab goes row, then its "?"; both show a ring. A focused row has a second ring round its name, on the untouched build too |
| Console errors | none new; edge has the same missing picture (404) as before |
| Drawing 50 rows, heavy, CPU 4x slower, one timing-lane run, taking turns, 48 draws each | median 108 ms before, 96 ms after; 876 → 815 elements. The machine was at load 47, so read it as "not slower" |
| Merge check with every feature branch | 28 of 29 without conflict. The other is `feature/app-review-working-notes`, which has the app's files deleted, so any change to them conflicts |

**Wrapping check** (`exercises`, six widths). I took a new "before" from the untouched build on the same sample data, instead of the shared
baseline of 23 December. On the final build, regular: **13 fixed, 11 new**. edge: **13 fixed, 13 new**. "New" is not empty; each one is a choice, or the tool's reading:
- "?" lies over the grey line (all widths) and, at 320 to 344, over 7 to 26 px of the number: that is its invisible 44 px touch area.
- Long typed names "cut after 2 lines": the brief's own rule.
- "Shoulders · Cable / Dec 22", "last one alone": the date's own line.
- "Posterior chain · / Barbell" and "Cardio · / Outdoor / Treadmill" at 320 to 344: breaks after the dot. These rows are about 16 px taller than their neighbours, still lower than before.

**Tests**
- `ExerciseLibraryList` (two files), after the last change to the component (only CSS changed after that): 16 passed. One test is new: whole parts, the date's own line, the year,
  no empty chart. The cardio test's expected text changed with the layout.
- `AppMachinePhotos`, `AppOpeningData`, `AppExerciseCreation`, `ExerciseMuscleHelp.weekly`, `exerciseLastDone`: 71 passed **with a longer time
  limit (90 s)**. With the normal 5 s limit, 5 and then 4 of them failed; every failure I saw named was a timeout, at a machine load of 40 to 50.
- `ExerciseLibrary` and four release-notes files: passed.
- `tsc -b`, `eslint`, `prettier`, `npm run build`: passed. `mobile/PARITY.md` fails prettier on `develop` too. No shared module changed, so no
  mobile checks were run. The full suites were not run.

## Pictures: `/tmp/relay-review/media/exercise-list/`
`training-exercises-[state-]before|after-<size>.png`, all from the same day and data. Recommended, in this order:
1. `before` and `after` at 390x844 (then 360x780 and 440x956)
2. `new-account-before` and `-after` at 390x844: 4 rows become 9
3. `five-years-before` and `-after` at 320x568
4. `text-200-before` and `-after` at 390x844
Also there: `long-names-…`, `dark-…`.

## Known gaps
- The native list keeps its layout, on purpose; PARITY.md says so.
- No real phone and no Safari. Even line lengths (`text-wrap: balance`) need Safari 17.5; older versions only wrap less evenly.
- Large text was tested through the browser's font size. Phones that enlarge text another way were not.
- **Assisted lifts were not tested**: searching the two largest sample accounts for "assisted" finds none.
- "≈" values (machine variants) were only seen with invented numbers; no sample account has one.
- Drawing time, the keyboard and "?" checks and the 14 sizes were measured before the last two small commits (breaks in long equipment names,
  whole cardio names). Row heights, the full catalogue and the wrapping check were measured on the final build.
- With 200% text the search field above the list is almost gone, as before. Not part of this change.

## What a reviewer should attack
- Tapping near the "?": its area reaches over the grey line, and at 320 to 344 over part of the number.
- The list while trends load or fail (no "Not trained", no date), a training block chosen in the options, hidden exercises.
- `:has()` and subgrid in Safari; both were already used in this app.
- Whether the two small extras belong in this change.

## Draft PR text
**Title:** Keep names and dates in one piece in the exercise list

**What changed and why.** In Training > Exercises the grey line under every name broke on phones, sometimes inside the date ("Dec / 22"), and
names such as "Romanian Deadlift" took two lines at 390 px. Now the name has the row's full width, with muscle, equipment and date below it and the number
and chart beside those. More exercises fit on the screen: 7 instead of 6 at 390x844, and 9 instead of 4 for a new account. With large browser
text the number moves below the words; before, names stood one letter per line. An exercise last trained in an earlier year shows that year,
as in the picker and the native app. The two buttons in the list's options stay on one line.

**How it was verified and how to try it.** Related tests, typecheck, lint and build passed (the three App test files only with a longer time limit,
on a busy machine). In a browser with four sample accounts at 320 to 1440 px, in
light and dark, and with text at 150% and 200%. Drawing 50 rows is not slower. To try it: open Training > Exercises on a phone, tap a row,
tap a "?", then search for "press".

**Risks.** Layout only: search, filters, sorting and saved data are untouched. The "?" now sits after the name, and its touch area covers a bit
of the grey line. Lift names longer than two lines end in "…"; the "?" beside them opens the full name.

**Android and iOS.** Suggestion, not tested on Android/iOS: the native list has the same narrow name column and could use the same layout.

Platforms: web (mobile gap recorded in mobile/PARITY.md)

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01E9xbzckBUghFQX9mwxBQ5W
