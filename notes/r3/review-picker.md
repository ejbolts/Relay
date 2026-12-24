# Review: B3 exercise picker (`feature/instant-exercise-picker`, 5499e15b)

**Verdict: merge after fixes.** Nothing is lost, duplicated or mis-saved, and the layout is clearly better. One small fix is needed: search results should appear in the same two steps as opening.

## Fixes

**1. Must fix: search results still draw the whole list before any of them show.** `ExercisePicker.tsx:143` (`allRows || query ? Infinity`).
- The letter shows at once, but the list under it is still the old one. The "after" GIF shows it: "cur" typed above Deadlift and Lat Pulldown.
- Fix: draw the first 16 results, then the rest, per search. About 5 lines plus one test. Patch: `/tmp/relay-review/r3/picker-results-first.patch` (applies; eslint passes; 24 of 24 picker tests pass). The code comment above it needs updating too.
- Processor time on the main thread, tracing, 4 rounds in turns, medians in ms (regular / heavy):

| | base | branch | with the patch |
| --- | --- | --- | --- |
| Open: first rows | 212 / 203 | 147 / 163 | same code |
| Open: whole list | 212 / 203 | 362 / 301 | same code |
| One letter: letter shows | 107 / 90 | 14 / 16 | 17 / 26 |
| One letter: visible rows right | 107 / 90 | 78 / 95 | **44 / 48** |
| Clear: visible rows right | 80 / 96 | 85 / 101 | **38 / 49** |

- Limit: this is work, not waiting time. By the clock (4x, only 2 rounds, machine load 70 to 90) the patch beat the branch in 5 of 6 comparisons, but the first letter's rows still came after base: 619 / 611 against 446 / 449 ms. Time it with 6 rounds before writing a number.
- A shorter wait than 250 ms would not help here: that timer only serves opening.

**2. Should fix: large text with the keyboard open.** `exercisePicker.css`, the two `.keyboard-visible` rules at the end. At 360 px and 200% text the search field shows less than one letter. Cap both sizes like the others: `min(2.75rem, 52px)` and `min(3.25rem, 60px)`. Tried: 0.6 to 5.3 letters at 200%, 7.5 to 8.7 at 130% (base: 0.3 and 11.2).

**3. Should fix: words.** The PR text and report say a tap chooses the row that is showing, and that base has no such moment. Both are wrong (see below). Retake the "after" GIF after fix 1.

## Tapping while the list changes
Real touches, 0 to 1,100 ms after a letter or clearing, 4x and 6x, 37 taps each on base and branch:

| | base | branch |
| --- | --- | --- |
| Chosen row was not the one on screen when the finger landed | 24 | 17 |
| Chosen row was on screen, but from the previous search | 0 | 7 |

So the branch is not worse than base; both can pick a row nobody saw if the list changes under the finger. With the patch it was 12 of 27, so I do not claim it cures this. No other row was ever marked. Enter does nothing on both.

## The claim
"About a third" is fair as an upper figure: 31% and 20% less work before the first rows. By the clock my runs were mixed (1673 to 883, 1285 to 1363, 1517 to 1270 ms; 2 rounds each). The whole list came later in the two runs that caught it: 2483 and 2019 against 1285 and 1517 ms.

## Optional
- Machine rows up to 350 px wide have an empty strip left of the buttons that ignores taps (28% of the row; base 23%).
- 67-letter custom names take 4 lines at 320 to 370 px.

## Checked and fine
- Same rows, order and headings as base in all body parts, all equipment, filter plus search, six searches, already added exercises. No duplicates. (A seventh, "c", was read before the branch had its results and not compared again.)
- Three-exercise set, swap, create from search, favourite with a double click, offline search and offline favourite error: same as base. The only screen using this picker is the workout logger; the routine editor and train together have their own.
- Timer against first touch, taps 0 to 260 ms after opening, a flick at once, Tab at once: all 92 rows, right row chosen, never held at row 16. Focus starts on Close, as before. For the first moment a screen reader finds only 16 rows.
- Exercises arriving late: the workout itself does not open before they load, on both.
- 320 to 440 px in steps of 10, 568 x 320, 1024, 1440, dark, OLED, 200% text, keyboard: no cut labels or sideways scroll. + beside the search is as easy to find and stays blue. The two "new" wraps (date on its own line) are better than base's line starting with a dot.
- Removed CSS: no other component uses those classes.
- No conflict with #676 or any other local feature branch. Release bullet, `Platforms: web`, prettier: fine. 6 tests fail on the old component.

## Not checked
Real phones, a real screen reader, iOS tap handling, the full suites.

## Pictures for the pull request (looked at: sharp, sample data only)
1. `logger-picker-two-chosen-after-360x780.png`, `-390x844.png`, `-440x956.png` (main)
2. `logger-picker-two-chosen-before-360x780.png`
3. `logger-picker-search-after-360x780.png`
4. `logger-picker-open-type-after-360x780.gif`, only after a retake


---

# Second look, eab1b46a (only what changed since 5499e15b)

**Verdict: merge after one fix, in the new hook.** The three earlier fixes are in and right. Two steps in search, the layout caps and the GIFs are fine.

## Must fix: the hook loses taps on a list that is not changing

Patch with 3 tests: `/tmp/relay-review/r3/picker-quick-taps.patch` (applies on eab1b46a; 33 of 33 picker tests, eslint, prettier and tsc pass; the 3 new tests fail on the pushed hook).

1. **Quick taps on several rows.** A busy page gets the second finger before the click of the first. The hook remembers only the last finger, so it drops the first tap. Real touches in Chromium, 3 to 4 rows one after the other, 0 to 300 ms apart, all rows long drawn, machine load about 55:

| | taps | lost | groups with a lost tap |
| --- | --- | --- | --- |
| pushed hook | 26 | 8 | 8 of 8 |
| no hook (5499e15b with the results-first patch) | 28 | 0 | 0 of 8 |
| with the patch | 27 | 0 | 0 of 8 |

   The no-hook row is from an earlier run of the same script. The overlap was counted for the other two. On a phone that is not busy the click comes first and nothing is lost.
2. **Touch clock behind the page clock.** Then every tap is ignored until the touch clock has caught up, also on a still list; for good if the browser gives 0. Shown with a unit test (clock one minute behind), not seen on a device. Vue 2.7 compares the same two times and has exceptions for browsers that report 0 or less (iOS 9, QtWebEngine). The patch accepts any tap from 2 seconds after a change.

The patch still stops wrong rows: 38 real taps at 4x while the list changed: 26 right, 0 wrong, 10 ignored that would have been another row, 2 ignored although right.

## The questions

- **Other taps on a still list:** touch, 450 and 900 ms press, tap after a long press, after a scroll, double tap, mouse, mouse dragged off, pen, Enter, Space, favourite: right (browser, with the patch; the first four and the double tap also on the pushed hook). Other rows arriving, a parent redraw or choosing a row do not start the guard again, because it follows the order of the whole result.
- **VoiceOver, TalkBack:** by reading: a click without a finger passes; one that brings its own finger passes on the same row. Not tried on a device.
- **iOS stamping touches later:** then only a change between finger down and lift is caught. The worst case is a wrong row, as on develop today.
- **8 of 39 right taps ignored:** a fair price. They fall within the change itself, and a second tap works. Telling them apart needs the old order and scroll position; not worth the code.
- **Search in two steps:** 14 random runs of fast typing, deleting, clearing and filter changes at 4x against a freshly opened picker: 13 equal, no duplicates. One was read too early (16 of 81 rows); replayed 3 times with a longer wait, all 81 arrived. No count is spoken, before or now; for the first moment a screen reader finds only 16 rows. Enter in the search does nothing, as on develop.
- **Whole list later:** still worth merging. Rows are only added at the end, so none move under the finger, and the first touch, wheel, scroll or key asks for the rest at once. In the first review quick flicks never stopped at row 16. The scroll bar gets shorter once. Say it plainly in the pull request: opening and letters are faster, but the visible results of one letter are not (308 to 372 and 438 to 409 ms), and the whole list comes later.
- **Tests:** honest. The stubs for frames and messages are undone after each test. They only never send two fingers before a click, which is why the loss was missed.
- Merges cleanly with origin/develop 6b2d36a1. Release bullet is right once the hook is fixed.

## Pictures for the pull request
1. `logger-picker-two-chosen-after-360x780.png`, `-390x844.png`, `-440x956.png` (main)
2. `logger-picker-two-chosen-before-360x780.png`
3. `logger-picker-search-after-360x780.png`
4. `logger-picker-open-type-after-360x780.gif` and `logger-picker-open-type-before-360x780.gif`: both retaken, looked at 12 frames of each: clean, they loop, sample data only. The patch changes nothing visible, so no retake.

Not checked: real phones, a real screen reader, iOS, the full suites, timings.
